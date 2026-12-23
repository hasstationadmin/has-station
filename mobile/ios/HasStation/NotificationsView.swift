import SwiftUI

/// The bell on Home: reminders and notices kept for 30 days, plus requests waiting for this person.
@MainActor
final class Inbox: ObservableObject {
    @Published var messages: [JSON] = []
    @Published var problem = ""
    @Published var loaded = false
    @Published var waiting = 0

    var unread: Int { messages.filter { !$0.readAt.exists }.count }

    func load() async {
        do {
            messages = try await API.shared.load("/notification-api/messages").messages.list
            problem = ""
        } catch { if !Task.isCancelled { problem = error.localizedDescription } }
        let requests = RequestStore()
        await requests.load()
        guard !Task.isCancelled else { return }
        waiting = requests.entries.filter { $0.record.canReview.bool || $0.record.needsRevision.bool }.count
        loaded = true
    }

    func markRead() async {
        let ids = messages.filter { !$0.readAt.exists }.map(\.id)
        guard !ids.isEmpty else { return }
        if let reply = try? await API.shared.load("/notification-api/messages/read", body: ["ids": ids]) { messages = reply.messages.list }
    }
}

struct NotificationsView: View {
    @Environment(\.dismiss) private var dismiss
    @ObservedObject var inbox: Inbox
    var openRequests: () -> Void

    var body: some View {
        NavigationStack {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 12) {
                    if inbox.waiting > 0 {
                        Button { dismiss(); openRequests() } label: {
                            HStack {
                                Label("\(inbox.waiting) request\(inbox.waiting == 1 ? "" : "s") need your action", systemImage: "tray.full.fill").font(.headline)
                                Spacer()
                                Image(systemName: "chevron.right")
                            }
                            .foregroundColor(.navy).card(16)
                        }
                        .buttonStyle(.plain)
                    }
                    if !inbox.problem.isEmpty { LoadProblem(text: inbox.problem) { Task { await inbox.load() } } }
                    else if !inbox.loaded { ProgressView().frame(maxWidth: .infinity, minHeight: 160) }
                    else if inbox.messages.isEmpty { Text("No notifications in the last 30 days.").foregroundColor(.muted).frame(maxWidth: .infinity, minHeight: 120) }
                    ForEach(inbox.messages) { message in
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text(message.title.text).font(.headline)
                                Spacer()
                                if !message.readAt.exists { Circle().fill(Color.brand).frame(width: 9, height: 9).accessibilityLabel("New") }
                            }
                            Text(message.body.text).font(.subheadline)
                            Text(message.at.pacificTime).font(.footnote).foregroundColor(.muted)
                        }
                        .foregroundColor(.navy).card(16)
                    }
                }
                .padding(16)
            }
            .refreshable { await inbox.load() }
            .background(PageBackground())
            .navigationTitle("Notifications").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
        .onDisappear { Task { await inbox.markRead() } }
    }
}
