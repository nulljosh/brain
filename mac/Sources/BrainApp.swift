import SwiftUI

@main struct BrainApp: App {
    @State private var store = Store()
    var body: some Scene {
        Window("Brain", id: "main") { ContentView(store: store) }
            .defaultSize(width: 1280, height: 820)
            .commands {
                CommandGroup(after: .toolbar) { Button("Refresh") { Task { await store.refresh() } }.keyboardShortcut("r") }
                CommandGroup(replacing: .help) { Link("Brain on the Web", destination: URL(string: "https://brain.jaybulb.com")!) }
            }
    }
}

struct ContentView: View {
    @Bindable var store: Store
    @State private var filter = ""

    private func rows(_ kind: Kind) -> [Project] {
        store.atlas.projects.filter { $0.kind == kind && (filter.isEmpty || $0.name.localizedStandardContains(filter) || ($0.about ?? "").localizedStandardContains(filter)) }
    }

    var body: some View {
        NavigationSplitView {
            List(selection: $store.selection) {
                ForEach(Kind.allCases) { kind in
                    let rows = rows(kind)
                    if !rows.isEmpty {
                        Section(kind.title) {
                            ForEach(rows) { p in
                                Label { Text(p.name) } icon: { Image(systemName: "circle.fill").font(.system(size: 8)).foregroundStyle(kind.color) }
                                    .badge(p.passages)
                                    .accessibilityElement(children: .ignore)
                                    .accessibilityLabel("\(p.name), \(p.passages) passages")
                            }
                        }
                    }
                }
            }
            .searchable(text: $filter, placement: .sidebar, prompt: "Filter projects")
            .overlay { if Kind.allCases.allSatisfy({ rows($0).isEmpty }) { ContentUnavailableView.search(text: filter) } }
            .navigationSplitViewColumnWidth(min: 200, ideal: 230, max: 320)
        } detail: {
            MapView(store: store)
                .frame(minWidth: 520, minHeight: 460)
                .background(Color(nsColor: .textBackgroundColor))
                .inspector(isPresented: Binding(get: { store.selection != nil }, set: { if !$0 { store.selection = nil } })) {
                    if let p = store.selection.flatMap({ store.byName[$0] }) { ProjectView(project: p, store: store).id(p.name) }
                }
                .onExitCommand { store.selection = nil }
        }
        .navigationTitle("Brain")
        .navigationSubtitle(store.problem ?? "\(store.atlas.projects.reduce(0) { $0 + $1.passages }.formatted()) passages in \(store.atlas.projects.count) projects")
        .task {
            await store.refresh()
            #if DEBUG
            await SelfShot.run(store)
            #endif
        }
    }
}

struct ProjectView: View {
    let project: Project
    let store: Store
    var body: some View {
        List {
            Section {
                VStack(alignment: .leading, spacing: 8) {
                    Text(project.name).font(.title2.bold())
                    if let about = project.about { Text(about).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true) }
                    if let site = project.site.flatMap(URL.init), site.scheme == "https" { Link("Open the site", destination: site) }
                }.padding(.vertical, 4)
            }
            if let near = project.near, !near.isEmpty {
                Section("Closest to") {
                    ForEach(near.compactMap { store.byName[$0] }) { p in
                        Button { store.selection = p.name } label: {
                            Label { Text(p.name) } icon: { Image(systemName: "circle.fill").font(.system(size: 8)).foregroundStyle(p.kind.color) }
                                .frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
                        }.buttonStyle(.plain)
                    }
                }
            }
            Section(project.docs.count == 1 ? "1 file" : "\(project.docs.count) files") {
                ForEach(project.docs) { d in
                    Link(destination: d.url) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(d.path).foregroundStyle(.primary)
                            Text("\(d.passages == 1 ? "1 passage" : "\(d.passages) passages"), \(d.day.formatted(date: .abbreviated, time: .omitted))").font(.caption).foregroundStyle(.secondary)
                        }.frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
                    }.buttonStyle(.plain)
                }
            }
        }
        .inspectorColumnWidth(min: 260, ideal: 300, max: 420)
    }
}
