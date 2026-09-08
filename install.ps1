param(
 [Parameter(Mandatory=$true)][string]$Project,
 [ValidateSet('gentle','pi','codex','claude')][string]$AgentHost='gentle',
 [switch]$DryRun,
 [switch]$Replace
)
$ErrorActionPreference='Stop'
$installArgs = @((Join-Path $PSScriptRoot 'scripts/install.py'),'--project',$Project,'--host',$AgentHost)
if ($DryRun) { $installArgs += '--dry-run' }
if ($Replace) { $installArgs += '--replace' }
if (Get-Command py -ErrorAction SilentlyContinue) { & py -3 @installArgs }
elseif (Get-Command python3 -ErrorAction SilentlyContinue) { & python3 @installArgs }
else { throw 'Python 3.9+ is required. You can also install this package directly with pi install .' }
exit $LASTEXITCODE
