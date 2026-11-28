import AppKit

let size = 1024
let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
let bounds = NSRect(x: 44, y: 44, width: 936, height: 936)
let background = NSBezierPath(roundedRect: bounds, xRadius: 204, yRadius: 204)
let gradient = NSGradient(starting: NSColor(srgbRed: 0.06, green: 0.09, blue: 0.15, alpha: 1), ending: NSColor(srgbRed: 0.14, green: 0.21, blue: 0.31, alpha: 1))!
gradient.draw(in: background, angle: 45)
NSColor(srgbRed: 0.32, green: 0.40, blue: 0.51, alpha: 0.35).setStroke()
background.lineWidth = 3; background.stroke()
for y in [271, 439, 609] {
    let grid = NSBezierPath(); grid.move(to: NSPoint(x: 238, y: y)); grid.line(to: NSPoint(x: 796, y: y)); grid.lineWidth = 4
    NSColor(srgbRed: 0.42, green: 0.51, blue: 0.65, alpha: 0.17).setStroke(); grid.stroke()
}
let rising = NSBezierPath(); rising.move(to: NSPoint(x: 236, y: 320))
for (x, y) in [(358,406),(481,359),(609,609),(790,759)] { rising.line(to: NSPoint(x: x, y: y)) }
rising.lineWidth = 42; rising.lineCapStyle = .round; rising.lineJoinStyle = .round
NSColor(srgbRed: 0.40, green: 0.90, blue: 0.76, alpha: 1).setStroke(); rising.stroke()
let curve = NSBezierPath(); curve.move(to: NSPoint(x: 236, y: 593))
curve.curve(to: NSPoint(x: 510, y: 459), controlPoint1: NSPoint(x: 399, y: 593), controlPoint2: NSPoint(x: 384, y: 439))
curve.curve(to: NSPoint(x: 790, y: 406), controlPoint1: NSPoint(x: 636, y: 479), controlPoint2: NSPoint(x: 661, y: 488))
curve.lineWidth = 28; curve.lineCapStyle = .round
NSColor(srgbRed: 0.54, green: 0.67, blue: 0.98, alpha: 0.95).setStroke(); curve.stroke()
NSColor(srgbRed: 0.56, green: 0.98, blue: 0.88, alpha: 1).setFill()
NSBezierPath(ovalIn: NSRect(x: 763, y: 732, width: 54, height: 54)).fill()
NSGraphicsContext.restoreGraphicsState()
let data = bitmap.representation(using: .png, properties: [:])!
try data.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
