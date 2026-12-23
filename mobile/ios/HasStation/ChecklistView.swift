import SwiftUI
import QuickLook

private struct ChecklistReply: Codable {
    struct Item: Codable, Identifiable { var id: String; var title: String; var version: String?; var format: String? }
    struct Category: Codable { var name: String; var items: [Item] }
    var categories: [Category]
}

struct ChecklistView: View {
    @EnvironmentObject private var session: Session
    @Binding var tab: AppTab
    @State private var reply: ChecklistReply?
    @State private var problem = ""
    @State private var opening: String?
    @State private var document: URL?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack { Text("Checklist").font(.title.bold()).foregroundColor(.navy); Spacer(); WorkspaceMenu() }
                Text("Safety essentials and employee forms, ready when you need them.").font(.subheadline).foregroundColor(.muted)
                if let reply {
                    ForEach(reply.categories, id: \.name) { category in
                        Text(category.name).font(.caption.bold()).tracking(2).foregroundColor(.muted)
                        ForEach(category.items) { card($0) }
                    }
                } else if problem.isEmpty { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
                if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
            }
            .padding(16)
        }
        .refreshable { await load() }
        .background(PageBackground())
        .task(id: session.workspace) { reply = nil; await load() }
        .quickLookPreview($document)
    }

    private func card(_ item: ChecklistReply.Item) -> some View {
        let emergency = item.id == "emergency-notification"
        return VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 14) {
                SiteImage(name: "checklist-resource-icon-v1.webp", folder: "/assets/").frame(width: 50, height: 50).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 3) {
                    Text(item.title).font(.headline).foregroundColor(.navy)
                    Text(item.version ?? "").font(.footnote).foregroundColor(.muted)
                }
            }
            HStack(spacing: 12) {
                if emergency, session.report?.canEpn == true { Button("View contacts") { tab = .epn }.buttonStyle(OutlineButton()) }
                else if !emergency { Button("Preview") { Task { await open(item, "preview") } }.buttonStyle(OutlineButton()) }
                Button(opening == item.id ? "Opening…" : "Open file") { Task { await open(item, "export") } }.buttonStyle(OutlineButton())
            }
            .disabled(opening != nil)
        }
        .card()
    }

    private func load() async {
        problem = ""
        do { reply = try await API.shared.get(ChecklistReply.self, "/has-report-api/checklist") }
        catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    /// The viewer has its own Share button for saving, printing or sending the file.
    private func open(_ item: ChecklistReply.Item, _ action: String) async {
        opening = item.id
        defer { opening = nil }
        problem = ""
        do { document = try await API.shared.file("/has-report-api/checklist/\(item.id)/\(action)", name: item.title + "." + (action == "preview" ? "pdf" : item.format ?? "pdf")) }
        catch { problem = error.localizedDescription }
    }
}
