#requires -Version 5.1
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$requiredNames = @(
  'SMOKE_URL',
  'SMOKE_ADMIN_EMAIL',
  'SMOKE_ADMIN_PASSWORD',
  'SMOKE_DOCTOR_EMAIL',
  'SMOKE_DOCTOR_PASSWORD'
)

foreach ($name in $requiredNames) {
  if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($name))) {
    throw "Required environment variable $name is not set."
  }
}

$targetUri = $null
try {
  $targetUri = [Uri]([Environment]::GetEnvironmentVariable('SMOKE_URL'))
} catch {
  throw 'SMOKE_URL must be an absolute HTTPS service URL.'
}

if (-not $targetUri.IsAbsoluteUri -or $targetUri.Scheme -ne 'https' -or
    $targetUri.AbsolutePath -ne '/' -or $targetUri.Query -or $targetUri.Fragment -or
    $targetUri.UserInfo) {
  throw 'SMOKE_URL must be an HTTPS origin without a path, query, fragment, or embedded credentials.'
}

[Net.ServicePointManager]::SecurityProtocol =
  [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$script:BaseUrl = $targetUri.GetLeftPart([UriPartial]::Authority)
$script:OriginalInterval = $null
$script:OriginalCaptured = $false
$script:AdminAuthenticated = $false
$script:PrimaryFailure = $null
$script:CleanupFailed = $false

$adminEmail = [Environment]::GetEnvironmentVariable('SMOKE_ADMIN_EMAIL')
$adminPassword = [Environment]::GetEnvironmentVariable('SMOKE_ADMIN_PASSWORD')
$doctorEmail = [Environment]::GetEnvironmentVariable('SMOKE_DOCTOR_EMAIL')
$doctorPassword = [Environment]::GetEnvironmentVariable('SMOKE_DOCTOR_PASSWORD')

$adminSession = New-Object -TypeName Microsoft.PowerShell.Commands.WebRequestSession
$doctorSession = New-Object -TypeName Microsoft.PowerShell.Commands.WebRequestSession
$publicSession = New-Object -TypeName Microsoft.PowerShell.Commands.WebRequestSession
$anonymousSession = New-Object -TypeName Microsoft.PowerShell.Commands.WebRequestSession

function Write-SmokeResult {
  param(
    [Parameter(Mandatory)]
    [string]$Message
  )

  $timestamp = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss'Z'")
  Write-Output "[$timestamp] $Message"
}

function Invoke-SmokeApi {
  param(
    [Parameter(Mandatory)]
    [ValidateSet('GET', 'POST', 'PATCH')]
    [string]$Method,

    [Parameter(Mandatory)]
    [string]$Path,

    [Parameter(Mandatory)]
    [Microsoft.PowerShell.Commands.WebRequestSession]$Session,

    [Parameter()]
    [hashtable]$Body
  )

  $request = @{
    Uri             = "$script:BaseUrl$Path"
    Method          = $Method
    WebSession      = $Session
    TimeoutSec      = 30
    ErrorAction     = 'Stop'
    UseBasicParsing = $true
    Verbose         = $false
    Debug           = $false
  }

  if ($PSBoundParameters.ContainsKey('Body')) {
    $request.ContentType = 'application/json'
    $request.Body = ConvertTo-Json -InputObject $Body -Compress
  }

  try {
    $response = Invoke-WebRequest @request
    $statusCode = [int]$response.StatusCode
    $content = [string]$response.Content
  } catch {
    $httpResponse = $_.Exception.Response
    if ($null -eq $httpResponse) {
      $exceptionType = $_.Exception.GetType().Name
      throw "$Method $Path did not return an HTTP response ($exceptionType); request details were withheld."
    }

    $statusCode = [int]$httpResponse.StatusCode
    $content = $null
  }

  $json = $null
  if (-not [string]::IsNullOrWhiteSpace($content)) {
    try {
      $json = ConvertFrom-Json -InputObject $content -ErrorAction Stop
    } catch {
      throw "$Method $Path returned a non-JSON response; response content was withheld."
    }
  }

  return [pscustomobject]@{
    StatusCode = $statusCode
    Json       = $json
  }
}

function Assert-StatusCode {
  param(
    [Parameter(Mandatory)][int]$Actual,
    [Parameter(Mandatory)][int]$Expected,
    [Parameter(Mandatory)][string]$Check
  )

  if ($Actual -ne $Expected) {
    throw "$Check expected HTTP $Expected but received HTTP $Actual."
  }
}

function Get-IntervalValue {
  param(
    [Parameter(Mandatory)]
    [psobject]$Response,

    [Parameter(Mandatory)]
    [string]$Check
  )

  if ($null -eq $Response.Json -or $Response.Json.success -ne $true -or
      $null -eq $Response.Json.data) {
    throw "$Check returned an unexpected response envelope; response content was withheld."
  }

  $interval = 0
  if (-not [int]::TryParse([string]$Response.Json.data.fixedStartIntervalMinutes, [ref]$interval)) {
    throw "$Check did not return a numeric fixedStartIntervalMinutes value."
  }

  return $interval
}

function Assert-LoginRole {
  param(
    [Parameter(Mandatory)]
    [string]$ExpectedRole,

    [Parameter(Mandatory)]
    [Microsoft.PowerShell.Commands.WebRequestSession]$Session,

    [Parameter(Mandatory)]
    [string]$Email,

    [Parameter(Mandatory)]
    [string]$Password
  )

  $login = Invoke-SmokeApi -Method 'POST' -Path '/api/v1/auth/login' -Session $Session -Body @{
    email    = $Email
    password = $Password
  }

  Assert-StatusCode -Actual $login.StatusCode -Expected 200 -Check "$ExpectedRole login"
  if ($null -eq $login.Json -or $login.Json.success -ne $true -or
      $null -eq $login.Json.data -or $login.Json.data.role -ne $ExpectedRole) {
    throw "$ExpectedRole login did not return the expected role; response content was withheld."
  }
}

function Set-Interval {
  param(
    [Parameter(Mandatory)][int]$Value,
    [Parameter(Mandatory)][int]$ExpectedStatus,
    [Parameter(Mandatory)][string]$Check,
    [Parameter(Mandatory)][Microsoft.PowerShell.Commands.WebRequestSession]$Session
  )

  $response = Invoke-SmokeApi -Method 'PATCH' -Path '/api/v1/admin/settings' -Session $Session -Body @{
    fixedStartIntervalMinutes = $Value
  }
  Assert-StatusCode -Actual $response.StatusCode -Expected $ExpectedStatus -Check $Check

  if ($ExpectedStatus -eq 200) {
    $actualInterval = Get-IntervalValue -Response $response -Check $Check
    if ($actualInterval -ne $Value) {
      throw "$Check returned interval $actualInterval instead of $Value."
    }
  }

  return $response
}

try {
  Assert-LoginRole -ExpectedRole 'ADMIN' -Session $adminSession -Email $adminEmail -Password $adminPassword
  $script:AdminAuthenticated = $true
  Write-SmokeResult 'PASS setup: ADMIN login -> HTTP 200; role verified.'

  $initial = Invoke-SmokeApi -Method 'GET' -Path '/api/v1/settings/public' -Session $publicSession
  Assert-StatusCode -Actual $initial.StatusCode -Expected 200 -Check 'a'
  $script:OriginalInterval = Get-IntervalValue -Response $initial -Check 'a'
  $script:OriginalCaptured = $true
  Write-SmokeResult "PASS a: public settings -> HTTP 200; original interval=$script:OriginalInterval."

  if ($script:OriginalInterval -ne 15) {
    throw "Precondition failed: expected the deployed baseline interval to be 15; found $script:OriginalInterval. No test update was issued."
  }

  $null = Set-Interval -Value 45 -ExpectedStatus 200 -Check 'b' -Session $adminSession
  Write-SmokeResult 'PASS b: ADMIN PATCH interval 45 -> HTTP 200; saved value=45.'

  $changed = Invoke-SmokeApi -Method 'GET' -Path '/api/v1/settings/public' -Session $publicSession
  Assert-StatusCode -Actual $changed.StatusCode -Expected 200 -Check 'c'
  $changedInterval = Get-IntervalValue -Response $changed -Check 'c'
  if ($changedInterval -ne 45) {
    throw "c expected public interval 45 but received $changedInterval."
  }
  Write-SmokeResult 'PASS c: public settings -> HTTP 200; interval=45.'
  [void](Read-Host 'Capture the Admin Settings screenshot showing 45 minutes, then press Enter to continue')

  $null = Set-Interval -Value 7 -ExpectedStatus 400 -Check 'd' -Session $adminSession
  $afterInvalid = Invoke-SmokeApi -Method 'GET' -Path '/api/v1/settings/public' -Session $publicSession
  Assert-StatusCode -Actual $afterInvalid.StatusCode -Expected 200 -Check 'd read-back'
  $afterInvalidInterval = Get-IntervalValue -Response $afterInvalid -Check 'd read-back'
  if ($afterInvalidInterval -ne 45) {
    throw "d expected the rejected value to leave interval 45 unchanged; received $afterInvalidInterval."
  }
  Write-SmokeResult 'PASS d: ADMIN PATCH interval 7 -> HTTP 400; interval remained 45.'

  Assert-LoginRole -ExpectedRole 'DOCTOR' -Session $doctorSession -Email $doctorEmail -Password $doctorPassword
  $doctorAttempt = Invoke-SmokeApi -Method 'PATCH' -Path '/api/v1/admin/settings' -Session $doctorSession -Body @{
    fixedStartIntervalMinutes = 45
  }
  Assert-StatusCode -Actual $doctorAttempt.StatusCode -Expected 403 -Check 'e DOCTOR access'

  $anonymousAttempt = Invoke-SmokeApi -Method 'PATCH' -Path '/api/v1/admin/settings' -Session $anonymousSession -Body @{
    fixedStartIntervalMinutes = 45
  }
  Assert-StatusCode -Actual $anonymousAttempt.StatusCode -Expected 401 -Check 'e anonymous access'
  Write-SmokeResult 'PASS e: DOCTOR PATCH -> HTTP 403; anonymous PATCH -> HTTP 401.'
} catch {
  $script:PrimaryFailure = $_.Exception.Message
} finally {
  if ($script:OriginalCaptured -and $script:AdminAuthenticated) {
    try {
      $beforeRestore = Invoke-SmokeApi -Method 'GET' -Path '/api/v1/settings/public' -Session $publicSession
      Assert-StatusCode -Actual $beforeRestore.StatusCode -Expected 200 -Check 'f pre-restore read'
      $currentInterval = Get-IntervalValue -Response $beforeRestore -Check 'f pre-restore read'
      if ($currentInterval -ne $script:OriginalInterval -and $currentInterval -ne 45) {
        throw "f detected unexpected interval $currentInterval; left it unchanged to avoid overwriting a concurrent update."
      }

      if ($currentInterval -eq 45) {
        $restore = Invoke-SmokeApi -Method 'PATCH' -Path '/api/v1/admin/settings' -Session $adminSession -Body @{
          fixedStartIntervalMinutes = $script:OriginalInterval
        }
        if ($restore.StatusCode -eq 401) {
          Assert-LoginRole -ExpectedRole 'ADMIN' -Session $adminSession -Email $adminEmail -Password $adminPassword
          Write-SmokeResult 'INFO f: re-authenticated the ADMIN session before restoration.'

          $afterReauth = Invoke-SmokeApi -Method 'GET' -Path '/api/v1/settings/public' -Session $publicSession
          Assert-StatusCode -Actual $afterReauth.StatusCode -Expected 200 -Check 'f post-auth read'
          $intervalAfterReauth = Get-IntervalValue -Response $afterReauth -Check 'f post-auth read'
          if ($intervalAfterReauth -eq 45) {
            $restore = Invoke-SmokeApi -Method 'PATCH' -Path '/api/v1/admin/settings' -Session $adminSession -Body @{
              fixedStartIntervalMinutes = $script:OriginalInterval
            }
          } elseif ($intervalAfterReauth -eq $script:OriginalInterval) {
            $restore = $null
          } else {
            throw "f detected unexpected interval $intervalAfterReauth after re-authentication; left it unchanged."
          }
        }

        if ($null -ne $restore) {
          Assert-StatusCode -Actual $restore.StatusCode -Expected 200 -Check 'f restore'
          $restoredValue = Get-IntervalValue -Response $restore -Check 'f restore'
          if ($restoredValue -ne $script:OriginalInterval) {
            throw 'Restore PATCH response did not contain the recorded original interval.'
          }
        } else {
          Write-SmokeResult 'INFO f: interval was already restored; no extra write was needed.'
        }
      } else {
        Write-SmokeResult 'INFO f: interval was already at the recorded original value; no extra write was needed.'
      }

      $confirmation = Invoke-SmokeApi -Method 'GET' -Path '/api/v1/settings/public' -Session $publicSession
      Assert-StatusCode -Actual $confirmation.StatusCode -Expected 200 -Check 'f verification'
      $confirmedValue = Get-IntervalValue -Response $confirmation -Check 'f verification'
      if ($confirmedValue -ne $script:OriginalInterval) {
        throw 'Public read-back did not match the recorded original interval.'
      }

      Write-SmokeResult "PASS f: restored and verified original interval=$script:OriginalInterval."
    } catch {
      $script:CleanupFailed = $true
      $exceptionType = $_.Exception.GetType().Name
      Write-SmokeResult "FAIL f: restoration could not be verified ($exceptionType); stop and contact the application owner."
    }
  } else {
    Write-SmokeResult 'SKIP f: original value or ADMIN session was unavailable; no setting update was issued.'
  }
}

if ($script:PrimaryFailure) {
  Write-SmokeResult "FAIL smoke: $script:PrimaryFailure"
}
if ($script:CleanupFailed) {
  throw 'Smoke validation failed because restoration could not be verified; review the redacted output and contact the application owner.'
}
if ($script:PrimaryFailure) {
  throw 'Smoke validation failed; review the redacted output after confirming cleanup.'
}

Write-SmokeResult 'PASS smoke: checks a-e completed and check f restored the original interval.'
