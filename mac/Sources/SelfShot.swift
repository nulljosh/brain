#if DEBUG
import SwiftUI

/// QA without screen permissions: `open Brain.app --args -selfshot YES` walks the app through its states,
/// saves a PNG of the window at each one in the container's tmp folder, then quits. Never in a release build.
@MainActor enum SelfShot {
    static func run(_ store: Store) async {
        guard UserDefaults.standard.bool(forKey: "selfshot") else { return }
        func shot(_ name: String) async {
            try? await Task.sleep(for: .seconds(1.6))
            guard let window = NSApp.windows.first(where: { $0.isVisible && $0.contentView != nil }), let view = window.contentView?.superview ?? window.contentView,
                  let rep = view.bitmapImageRepForCachingDisplay(in: view.bounds) else { return print("no window for \(name)") }
            window.effectiveAppearance.performAsCurrentDrawingAppearance { view.cacheDisplay(in: view.bounds, to: rep) }
            try? rep.representation(using: .png, properties: [:])?.write(to: URL.temporaryDirectory.appending(path: "brain-\(name).png"))
        }
        // The sidebar's glass doesn't show up in a window capture, so photograph each list on its own too.
        func lists(_ name: String) {
            func tables(_ v: NSView) -> [NSTableView] { (v as? NSTableView).map { [$0] } ?? v.subviews.flatMap(tables) }
            guard let root = NSApp.windows.first(where: \.isVisible)?.contentView?.superview else { return }
            for (i, table) in tables(root).enumerated() {
                let rect = table.visibleRect
                notes.append("\(name) list \(i): \(table.numberOfRows) rows, showing \(Int(rect.width))x\(Int(rect.height)), window dark: \(table.effectiveAppearance.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua)")
                guard rect.width > 1, rect.height > 1, let rep = table.bitmapImageRepForCachingDisplay(in: rect) else { continue }
                table.effectiveAppearance.performAsCurrentDrawingAppearance { table.cacheDisplay(in: rect, to: rep) }
                try? rep.representation(using: .png, properties: [:])?.write(to: URL.temporaryDirectory.appending(path: "brain-\(name)-list\(i).png"))
            }
        }
        var notes: [String] = []
        let clock = ContinuousClock()
        let took = clock.measure { _ = MapLayout(store.atlas.projects, in: CGSize(width: 1040, height: 760)) }
        let small = MapLayout(store.atlas.projects, in: CGSize(width: 520, height: 460))
        let facts = "layout \(took); placed small \(small.spots.count) of \(store.atlas.projects.count) at step \(small.step); problem \(store.problem ?? "none")"
        let window = NSApp.windows.first { $0.isVisible }
        window?.setContentSize(NSSize(width: 1280, height: 820))
        NSApp.appearance = NSAppearance(named: .aqua); await shot("light")
        store.selection = "gastown"; await shot("picked"); lists("picked")
        NSApp.appearance = NSAppearance(named: .darkAqua); await shot("dark"); lists("dark")
        window?.setContentSize(NSSize(width: 780, height: 500)); await shot("small")
        try? (facts + "\n" + notes.joined(separator: "\n") + "\n").write(to: URL.temporaryDirectory.appending(path: "brain-facts.txt"), atomically: true, encoding: .utf8)
        NSApp.terminate(nil)
    }
}
#endif
