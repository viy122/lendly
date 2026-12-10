# Saves a full-screen capture of the primary monitor (including the Windows taskbar clock)
# as PNG evidence for a Selenium test. Usage: powershell -File capture-screen.ps1 -Out <path.png>
# Before capturing, the test Chrome window (the one using the lendly-wdio-profile) is brought to
# the front and maximized, so the capture shows the test even if another window was clicked.
param([Parameter(Mandatory = $true)][string]$Out)

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -Namespace Native -Name Win -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(System.IntPtr hWnd);
[DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr hWnd, int nCmdShow);
[DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, System.UIntPtr dwExtraInfo);
'@
# Without DPI awareness Windows reports a scaled-down screen and the capture is cropped.
[void][Native.Win]::SetProcessDPIAware()

# Find the test Chrome's window: the chrome.exe started with the test profile that owns a window.
$testIds = Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" |
    Where-Object { $_.CommandLine -like '*lendly-wdio-profile*' } | ForEach-Object { $_.ProcessId }
$window = Get-Process -Id $testIds -ErrorAction SilentlyContinue |
    Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1
if ($window) {
    $h = $window.MainWindowHandle
    for ($try = 0; $try -lt 3 -and [Native.Win]::GetForegroundWindow() -ne $h; $try++) {
        # Windows only lets a process take the foreground right after a key event; a lone Alt
        # press/release satisfies that without typing anything into any window.
        [Native.Win]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
        [Native.Win]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
        [void][Native.Win]::ShowWindow($h, 3)   # SW_MAXIMIZE
        [void][Native.Win]::SetForegroundWindow($h)
        Start-Sleep -Milliseconds 400
    }
}

$bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$bitmap = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
try {
    $graphics.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
    $bitmap.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
} finally {
    $graphics.Dispose()
    $bitmap.Dispose()
}
