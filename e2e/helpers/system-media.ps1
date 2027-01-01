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
while ($null -ne ($command = [Console]::In.ReadLine())) {
    $session = $controls.GetSessions() | Where-Object { $_.SourceAppUserModelId -eq $Id } | Select-Object -First 1
    $answer = 'not listed'
    if ($session) {
        $answer = switch ($command) {
            'next' { Wait-Operation ($session.TrySkipNextAsync()) ([bool]) }
            'previous' { Wait-Operation ($session.TrySkipPreviousAsync()) ([bool]) }
            'toggle' { Wait-Operation ($session.TryTogglePlayPauseAsync()) ([bool]) }
            'title' { (Wait-Operation ($session.TryGetMediaPropertiesAsync()) $Properties).Title }
            'state' {
                $info = $session.GetPlaybackInfo()
                "$($info.PlaybackStatus) previous=$($info.Controls.IsPreviousEnabled) next=$($info.Controls.IsNextEnabled)"
            }
        }
    }
    [Console]::Out.WriteLine($answer)
}
