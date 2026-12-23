import SwiftUI

struct Doc: Codable, Hashable, Identifiable {
    let path: String, url: URL, date: String, passages: Int
    var id: String { url.absoluteString }
    var day: Date { (try? Date(date, strategy: .iso8601.year().month().day())) ?? .distantPast }
}

enum Kind: String, Codable, CaseIterable, Identifiable {
    case apps, games, tools, science, writing
    var id: Self { self }
    var title: String { self == .science ? "Science and AI" : rawValue.capitalized }
    /// The same five hues as public/tokens.css, light then dark.
    var color: Color {
        switch self {
        case .apps: Color(light: 0x257de0, dark: 0x338ced)
        case .games: Color(light: 0xf47230, dark: 0xe76624)
        case .tools: Color(light: 0x00b894, dark: 0x00a888)
        case .science: Color(light: 0xf2a600, dark: 0xd28e05)
        case .writing: Color(light: 0xee7fac, dark: 0xe24d8b)
        }
    }
}

struct Project: Codable, Hashable, Identifiable {
    let name: String, kind: Kind, passages: Int
    let about: String?, site: String?, near: [String]?
    var docs: [Doc]
    var id: String { name }
}

struct Atlas: Codable {
    let built: String
    var projects: [Project]

    /// Newest files first, so they sit in the middle of each disc.
    static func decode(_ data: Data) throws -> Atlas {
        var atlas = try JSONDecoder().decode(Atlas.self, from: data)
        for i in atlas.projects.indices { atlas.projects[i].docs.sort { $0.date > $1.date } }
        return atlas
    }

    func fade(_ doc: Doc) -> Double {
        let now = (try? Date(built, strategy: .iso8601.year().month().day())) ?? .now
        let days = now.timeIntervalSince(doc.day) / 86_400
        return days <= 7 ? 1 : days <= 31 ? 0.78 : days <= 62 ? 0.55 : 0.34
    }
}

@MainActor @Observable final class Store {
    private(set) var atlas: Atlas
    private(set) var byName: [String: Project] = [:]
    private(set) var problem: String?
    var selection: String?
    private let cache = URL.cachesDirectory.appending(path: "atlas.json")

    /// Opens at once on the last copy, or the one shipped in the app. The network only refreshes it.
    init() {
        let shipped = Bundle.main.url(forResource: "atlas", withExtension: "json")!
        atlas = (try? Atlas.decode(Data(contentsOf: cache))) ?? (try! Atlas.decode(Data(contentsOf: shipped)))
        index()
    }

    func refresh() async {
        do {
            let request = URLRequest(url: URL(string: "https://brain.jaybulb.com/atlas.json")!, cachePolicy: .reloadIgnoringLocalCacheData)
            let (data, response) = try await URLSession.shared.data(for: request)
            guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
            atlas = try Atlas.decode(data)
            index()
            try? data.write(to: cache)
            problem = nil
        } catch is CancellationError {
        } catch { problem = "Couldn't refresh. Showing the copy from \(atlas.built)." }
    }

    private func index() { byName = Dictionary(atlas.projects.map { ($0.name, $0) }, uniquingKeysWith: { a, _ in a }) }
}

extension Color {
    init(light: UInt32, dark: UInt32) {
        self.init(nsColor: NSColor(name: nil) { look in
            let hex = look.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? dark : light
            return NSColor(srgbRed: CGFloat(hex >> 16 & 255) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1)
        })
    }
}
