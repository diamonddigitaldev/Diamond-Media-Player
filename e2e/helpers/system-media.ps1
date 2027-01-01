# Windows' media controls for one app, which media keys and headphones use. Reads a command a line, and answers each
# with a line. It only ever acts on the app with this ID.
param([Parameter(Mandatory)][string]$Id)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
function Wait-Operation($operation, $type) {
    $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
    $task.Wait(5000) | Out-Null
    $task.Result
}
$Manager = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$Properties = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
$controls = Wait-Operation ($Manager::RequestAsync()) $Manager
[Console]::Out.WriteLine('ready')
function Get-Session { $controls.GetSessions() | Where-Object { $_.SourceAppUserModelId -eq $Id } | Select-Object -First 1 }
while ($null -ne ($command = [Console]::In.ReadLine())) {
    if ($command -eq 'watch') {
        # Whether the app is there all through the next 2 seconds.
        [Console]::Out.WriteLine('watching')
        $until = (Get-Date).AddSeconds(2)
        $answer = 'stayed'
        while ((Get-Date) -lt $until) { if (-not (Get-Session)) { $answer = 'went' } }
        [Console]::Out.WriteLine($answer)
        continue
    }
    $session = Get-Session
    $answer = 'not listed'
    if ($session) {
        $answer = switch ($command) {
            'next' { Wait-Operation ($session.TrySkipNextAsync()) ([bool]) }
            'previous' { Wait-Operation ($session.TrySkipPreviousAsync()) ([bool]) }
            'toggle' { Wait-Operation ($session.TryTogglePlayPauseAsync()) ([bool]) }
            'title' { (Wait-Operation ($session.TryGetMediaPropertiesAsync()) $Properties).Title }
            'length' { [int]$session.GetTimelineProperties().EndTime.TotalSeconds }
            'position' { [int]$session.GetTimelineProperties().Position.TotalSeconds }
            'to20' { Wait-Operation ($session.TryChangePlaybackPositionAsync([TimeSpan]::FromSeconds(20).Ticks)) ([bool]) }
            'state' {
                $info = $session.GetPlaybackInfo()
                "$($info.PlaybackStatus) previous=$($info.Controls.IsPreviousEnabled) next=$($info.Controls.IsNextEnabled)"
            }
        }
    }
    [Console]::Out.WriteLine($answer)
}
