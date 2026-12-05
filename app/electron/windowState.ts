import { app, screen, type BrowserWindow, type Display, type Rectangle } from 'electron'
import fs from 'node:fs'
import path from 'node:path'

const MIN_WIDTH = 920
const MIN_HEIGHT = 600
const DEFAULT_WIDTH = 1360
const DEFAULT_HEIGHT = 860
const SAVE_DELAY_MS = 400

export interface WindowState {
  x: number
  y: number
  width: number
  height: number
  maximized: boolean
}

export interface RestoredWindowState {
  bounds: Rectangle
  maximized: boolean
}

let saveTimer: ReturnType<typeof setTimeout> | null = null
let pendingWindow: BrowserWindow | null = null

function statePath() {
  return path.join(app.getPath('userData'), 'polymatica-window.json')
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null
}

export function readWindowState(): WindowState | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(statePath(), 'utf8')) as Record<string, unknown>
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    const x = finiteNumber(parsed.x)
    const y = finiteNumber(parsed.y)
    const width = finiteNumber(parsed.width)
    const height = finiteNumber(parsed.height)
    if (x === null || y === null || width === null || height === null) return null
    return { x, y, width, height, maximized: parsed.maximized === true }
  } catch {
    return null
  }
}

function overlapArea(a: Rectangle, b: Rectangle): number {
  const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x))
  const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
  return width * height
}

function displayCoverage(bounds: Rectangle): { display: Display | null; covered: number } {
  let best: Display | null = null
  let bestArea = 0
  let covered = 0
  for (const display of screen.getAllDisplays()) {
    const area = overlapArea(bounds, display.workArea)
    covered += area
    if (area > bestArea) {
      best = display
      bestArea = area
    }
  }
  return { display: best, covered }
}

/** Move a partly off-screen window back into the nearest work area without resizing it. */
function clampToWorkArea(bounds: Rectangle, area: Rectangle): Rectangle {
  return {
    width: bounds.width,
    height: bounds.height,
    x: Math.min(Math.max(bounds.x, area.x), area.x + Math.max(0, area.width - bounds.width)),
    y: Math.min(Math.max(bounds.y, area.y), area.y + Math.max(0, area.height - bounds.height)),
  }
}

function centeredDefault(): Rectangle {
  const { workArea } = screen.getPrimaryDisplay()
  return {
    width: DEFAULT_WIDTH,
    height: DEFAULT_HEIGHT,
    x: Math.round(workArea.x + (workArea.width - DEFAULT_WIDTH) / 2),
    y: Math.round(workArea.y + (workArea.height - DEFAULT_HEIGHT) / 2),
  }
}

export function initialWindowState(): RestoredWindowState {
  const saved = readWindowState()
  if (!saved) return { bounds: centeredDefault(), maximized: false }

  const requested: Rectangle = {
    x: saved.x,
    y: saved.y,
    width: Math.max(MIN_WIDTH, saved.width),
    height: Math.max(MIN_HEIGHT, saved.height),
  }
  const { display, covered } = displayCoverage(requested)
  if (!display) return { bounds: centeredDefault(), maximized: saved.maximized }

  // A window spanning adjacent displays is already fully visible; leave it alone.
  if (covered >= requested.width * requested.height) {
    return { bounds: requested, maximized: saved.maximized }
  }

  return { bounds: clampToWorkArea(requested, display.workArea), maximized: saved.maximized }
}

function writeWindowState(win: BrowserWindow | null) {
  if (!win || win.isDestroyed()) return
  const bounds = win.getNormalBounds()
  const state: WindowState = {
    x: bounds.x,
    y: bounds.y,
    width: Math.max(MIN_WIDTH, bounds.width),
    height: Math.max(MIN_HEIGHT, bounds.height),
    // Fullscreen is not remembered, so it reopens in its normal state.
    maximized: win.isMaximized() && !win.isFullScreen(),
  }
  try {
    fs.mkdirSync(path.dirname(statePath()), { recursive: true })
    fs.writeFileSync(statePath(), JSON.stringify(state, null, 2) + '\n')
  } catch {
    /* a failed window-state write must not block the app */
  }
}

export function scheduleWindowStateSave(win: BrowserWindow) {
  if (win.isDestroyed()) return
  pendingWindow = win
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    writeWindowState(pendingWindow)
    pendingWindow = null
  }, SAVE_DELAY_MS)
}

export function flushWindowState(win: BrowserWindow | null = pendingWindow) {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = null
  pendingWindow = null
  writeWindowState(win)
}
