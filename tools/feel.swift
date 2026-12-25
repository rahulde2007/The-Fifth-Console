// The Mac side of vibration while developing. Started by vite.config.js.
// stdin:  "."          one Force Touch tick on the trackpad
//         "r 255 0"    left and right motor of a ShanWan pad (Ant Esports, Redgear…)
// stdout: "p 0 255" how far its two triggers are pulled, whenever that changes
//         "pad 1" or "pad 0" when such a pad comes or goes, "sent" / "failed" on change
import AppKit
import IOKit.hid
setbuf(stdout, nil)
var pad: IOHIDDevice?, stop: DispatchWorkItem?, was = ""
let report = UnsafeMutablePointer<UInt8>.allocate(capacity: 64)
var pulled = [0, 0]
func read(_ p: UnsafeMutablePointer<UInt8>, _ n: Int) { // the last two pressure bytes; the plain buttons if it measures none
  guard n >= 19 else { return }
  let now = [0, 1].map { p[17 + $0] > 0 ? Int(p[17 + $0]) : (p[0] >> (6 + $0)) & 1 == 1 ? 255 : 0 }
  if now != pulled { pulled = now; print("p \(now[0]) \(now[1])") }
}
func note(_ s: String) { if s != was { was = s; print(s) } }
func rumble(_ l: UInt8, _ r: UInt8) {
  guard let pad else { return }
  let b: [UInt8] = [2, 8, r, l, 255, 0, 0, 0]
  note(IOHIDDeviceSetReport(pad, kIOHIDReportTypeOutput, 0, b, b.count) == kIOReturnSuccess ? "sent" : "failed")
  stop?.cancel()
  if l > 0 || r > 0 { let w = DispatchWorkItem { rumble(0, 0) }; stop = w; DispatchQueue.main.asyncAfter(deadline: .now() + 0.35, execute: w) } // never left running
}
let hid = IOHIDManagerCreate(kCFAllocatorDefault, 0)
IOHIDManagerSetDeviceMatching(hid, ["VendorID": 0x2563, "ProductID": 0x0575] as CFDictionary)
IOHIDManagerRegisterDeviceMatchingCallback(hid, { _, _, _, d in
  pad = d; print("pad 1")
  IOHIDDeviceRegisterInputReportCallback(d, report, 64, { _, _, _, _, _, p, n in read(p, n) }, nil)
}, nil)
IOHIDManagerRegisterDeviceRemovalCallback(hid, { _, _, _, _ in pad = nil; print("pad 0") }, nil)
IOHIDManagerScheduleWithRunLoop(hid, CFRunLoopGetMain(), CFRunLoopMode.defaultMode.rawValue)
IOHIDManagerOpen(hid, 0)
Thread.detachNewThread {
  while let line = readLine() {
    let w = line.split(separator: " ")
    DispatchQueue.main.async {
      if w.first == "r", w.count == 3 { rumble(UInt8(w[1]) ?? 0, UInt8(w[2]) ?? 0) }
      else if line == "." { NSHapticFeedbackManager.defaultPerformer.perform(.levelChange, performanceTime: .now) }
    }
  }
  DispatchQueue.main.async { rumble(0, 0); exit(0) }
}
CFRunLoopRun()
