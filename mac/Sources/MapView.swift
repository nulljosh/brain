import SwiftUI

/// Where every project sits. The same rules as layout() in public/index.html: each kind has its own corner,
/// biggest first, every project takes the free spot nearest its kind's middle, and the dots shrink until it fits.
struct MapLayout {
    struct Spot { var center: CGPoint, radius: CGFloat, half: CGFloat, low: CGFloat }
    var step: CGFloat = 9
    var spots: [String: Spot] = [:]
    static let golden = Double.pi * (3 - 5.0.squareRoot())
    static let home: [Kind: CGPoint] = [.apps: .init(x: -0.42, y: 0.02), .tools: .init(x: 0.6, y: -0.1), .games: .init(x: 0.12, y: -0.62),
                                        .science: .init(x: 0.16, y: 0.5), .writing: .init(x: 0.62, y: 0.7)]

    static func seed(_ i: Int, _ step: CGFloat) -> CGPoint {
        let r = step * (Double(i) + 0.5).squareRoot(), a = Double(i) * golden
        return CGPoint(x: r * cos(a), y: r * sin(a))
    }

    init(_ projects: [Project], in size: CGSize) {
        guard size.width > 100, size.height > 100 else { return }
        let font = NSFont.systemFont(ofSize: 11, weight: .medium)
        let halves = projects.map { ($0.name as NSString).size(withAttributes: [.font: font]).width / 2 + 4 }
        step = 10
        while step >= 2 {
            var put: [(name: String, spot: Spot, label: CGFloat)] = []
            for (p, label) in zip(projects, halves) {
                let r = step * Double(p.passages).squareRoot() + step, half = max(r, label), home = Self.home[p.kind]!
                var found: Spot?
                for k in 0..<7000 {
                    let d = Double(k) * 0.14, a = Double(k) * Self.golden
                    let x = home.x * size.width / 2 + d * cos(a) * 1.3, y = home.y * size.height / 2 + d * sin(a), low = y + r + 17
                    if abs(x) + half > size.width / 2 - 12 || y - r < -size.height / 2 + 12 || low > size.height / 2 - 8 { continue }
                    let free = put.allSatisfy { q in
                        let s = q.spot, dx = abs(x - s.center.x)
                        return hypot(x - s.center.x, y - s.center.y) >= r + s.radius + step * 1.4
                            && (dx >= label + s.half + 4 || low <= s.center.y - s.radius - 2 || y + r >= s.low + 2)
                            && (dx >= q.label + half + 4 || s.low <= y - r - 2 || s.center.y + s.radius >= low + 2)
                    }
                    if free { found = Spot(center: .init(x: x, y: y), radius: r, half: half, low: low); break }
                }
                guard let found else { break }
                put.append((p.name, found, label))
            }
            if put.count == projects.count {
                for item in put {
                    var s = item.spot
                    s.center.x += size.width / 2; s.center.y += size.height / 2
                    spots[item.name] = s
                }
                return
            }
            step -= 0.25
        }
    }

    func name(at point: CGPoint) -> String? {
        spots.map { ($0.key, hypot(point.x - $0.value.center.x, point.y - $0.value.center.y) - max($0.value.radius + 6, 18)) }
            .filter { $0.1 < 0 }.min { $0.1 < $1.1 }?.0
    }
}

struct MapView: View {
    let store: Store
    @State private var layout: MapLayout?
    @State private var hover: String?

    var body: some View {
        GeometryReader { geo in
            Canvas { context, _ in if let layout { draw(context, layout) } }
                .contentShape(Rectangle())
                .onContinuousHover { phase in
                    if case .active(let p) = phase { hover = layout?.name(at: p) } else { hover = nil }
                }
                .onTapGesture { store.selection = layout?.name(at: $0) }
                .task(id: Key(size: geo.size, built: store.atlas.built, count: store.atlas.projects.count)) {
                    let projects = store.atlas.projects, size = geo.size
                    if layout != nil { try? await Task.sleep(for: .milliseconds(60)) } // let a window drag settle
                    if Task.isCancelled { return }
                    layout = await Task.detached { MapLayout(projects, in: size) }.value
                }
        }
        .accessibilityElement()
        .accessibilityLabel("Map of \(store.atlas.projects.count) projects, one dot per passage. The sidebar lists the same projects.")
    }

    private struct Key: Equatable { let size: CGSize, built: String, count: Int }

    private func draw(_ context: GraphicsContext, _ layout: MapLayout) {
        let focus = (hover ?? store.selection).flatMap { store.byName[$0] }
        let near = Set(focus?.near ?? [])
        if let focus, let a = layout.spots[focus.name] {
            for name in near {
                guard let b = layout.spots[name] else { continue }
                let t = atan2(b.center.y - a.center.y, b.center.x - a.center.x)
                let p = CGPoint(x: a.center.x + cos(t) * (a.radius + 3), y: a.center.y + sin(t) * (a.radius + 3))
                let q = CGPoint(x: b.center.x - cos(t) * (b.radius + 3), y: b.center.y - sin(t) * (b.radius + 3))
                var line = Path()
                line.move(to: p)
                line.addQuadCurve(to: q, control: .init(x: (p.x + q.x) / 2 - (q.y - p.y) * 0.12, y: (p.y + q.y) / 2 + (q.x - p.x) * 0.12))
                context.stroke(line, with: .color(.primary), lineWidth: 1.5)
            }
        }
        for project in store.atlas.projects {
            guard let spot = layout.spots[project.name] else { continue }
            let lit = focus == nil || focus == project || near.contains(project.name) ? 1.0 : 0.16
            var i = 0
            for doc in project.docs {
                var dots = Path()
                for _ in 0..<doc.passages {
                    let s = MapLayout.seed(i, layout.step), r = layout.step * 0.74
                    dots.addEllipse(in: CGRect(x: spot.center.x + s.x - r, y: spot.center.y + s.y - r, width: r * 2, height: r * 2))
                    i += 1
                }
                context.fill(dots, with: .color(project.kind.color.opacity(lit * store.atlas.fade(doc))))
            }
            context.draw(Text(project.name).font(.system(size: 11, weight: .medium)).foregroundStyle(.primary.opacity(lit)),
                         at: .init(x: spot.center.x, y: spot.center.y + spot.radius + 3), anchor: .top)
        }
    }
}
