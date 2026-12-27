/** Starts the installed Chrome without a window, on the real graphics card, for the tools in this folder. */
import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'

const CARD = ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--force_high_performance_gpu', '--hide-scrollbars']

/**
 * Windows 11 runs programs that have no window in efficiency mode, which makes them up to four times slower and
 * uneven. This asks for normal speed, for the browser started here and its child processes only.
 */
function normalSpeed(pid) {
  if (process.platform !== 'win32') return null
  const script = `
    Add-Type -Namespace Win -Name Speed -MemberDefinition '[StructLayout(LayoutKind.Sequential)] public struct State { public uint Version; public uint Control; public uint On; } [DllImport("kernel32.dll")] public static extern bool SetProcessInformation(IntPtr handle, int kind, ref State state, int size);'
    $done = @{}
    while (Get-Process -Id ${pid} -ErrorAction SilentlyContinue) {
      $ids = @(${pid}) + @(Get-CimInstance Win32_Process -Filter "ParentProcessId=${pid}" | ForEach-Object { $_.ProcessId })
      foreach ($id in $ids) {
        if ($done[$id]) { continue }
        $p = Get-Process -Id $id -ErrorAction SilentlyContinue
        if (-not $p) { continue }
        $s = New-Object Win.Speed+State
        $s.Version = 1; $s.Control = 1; $s.On = 0
        $done[$id] = [Win.Speed]::SetProcessInformation($p.Handle, 4, [ref]$s, 12)
      }
      Start-Sleep -Milliseconds 150
    }`
  return spawn('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { stdio: 'ignore', windowsHide: true })
}

export async function openChrome(extra = []) {
  const server = await chromium.launchServer({ channel: 'chrome', headless: true, args: [...CARD, ...extra] })
  const helper = normalSpeed(server.process().pid)
  const browser = await chromium.connect(server.wsEndpoint())
  return {
    browser,
    async close() {
      await browser.close().catch(() => {})
      await server.close().catch(() => {})
      helper?.kill()
    },
  }
}
