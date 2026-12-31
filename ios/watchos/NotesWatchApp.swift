import SwiftUI

@main
struct NotesWatchApp: App {
    var body: some Scene {
        WindowGroup { NoteList() }
    }
}

private let yellow = Color(red: 1, green: 0.8, blue: 0.19)

/// One of the public notes the site publishes, carried in the app so it reads offline.
struct Note: Identifiable, Hashable {
    let id, title: String
    let lines: [String]

    init?(url: URL) {
        guard let text = try? String(contentsOf: url, encoding: .utf8) else { return nil }
        var lines = text.split(separator: "\n").map(String.init).filter { !$0.hasPrefix("```") }
        id = url.lastPathComponent
        if let first = lines.first, first.hasPrefix("# ") {
            title = String(first.dropFirst(2))
            lines.removeFirst()
        } else {
            title = url.deletingPathExtension().lastPathComponent
        }
        // a table's rule, and the header row above it, carry nothing on a watch
        let rule = { (line: String) in line.hasPrefix("|") && line.allSatisfy { "|-: ".contains($0) } }
        self.lines = lines.indices.filter { i in
            !rule(lines[i]) && !(i + 1 < lines.count && rule(lines[i + 1]))
        }.map { lines[$0] }
    }

    static let all: [Note] = (Bundle.main.urls(forResourcesWithExtension: "md", subdirectory: nil) ?? [])
        .compactMap(Note.init)
        .sorted { ($0.id == "master.md" ? 0 : 1, $0.title) < ($1.id == "master.md" ? 0 : 1, $1.title) }
}

private struct NoteList: View {
    var body: some View {
        NavigationStack {
            List(Note.all) { note in
                NavigationLink(note.title) {
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 8) {
                            ForEach(Array(note.lines.enumerated()), id: \.offset) { Line(text: $0.element) }
                        }
                    }
                    .navigationTitle(note.title)
                }
            }
            .navigationTitle("Notes")
        }
    }
}

private struct Line: View {
    let text: String

    var body: some View {
        if text.hasPrefix("#") {
            Text(inline(String(text.drop { $0 == "#" || $0 == " " }))).font(.headline).foregroundStyle(yellow)
        } else if text.hasPrefix("|") {
            let cells = text.split(separator: "|").map { $0.trimmingCharacters(in: .whitespaces) }
            VStack(alignment: .leading, spacing: 2) {
                Text(inline(cells.first ?? "")).font(.headline)
                Text(inline(cells.dropFirst().joined(separator: " · "))).font(.caption2)
            }
        } else {
            Text(inline(bulleted(text.trimmingCharacters(in: .whitespaces))))
        }
    }

    private func bulleted(_ s: String) -> String {
        for (mark, sign) in [("- [ ] ", "○ "), ("- [x] ", "✓ "), ("- ", "• ")] where s.hasPrefix(mark) {
            return sign + s.dropFirst(mark.count)
        }
        return s
    }

    private func inline(_ s: String) -> AttributedString {
        (try? AttributedString(markdown: s, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace))) ?? AttributedString(s)
    }
}
