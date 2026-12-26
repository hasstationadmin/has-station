import SwiftUI

/// Home, for the owner only: look at the app as a role or as one employee. Nothing can be saved meanwhile.
struct PreviewPicker: View {
    @EnvironmentObject private var session: Session
    @State private var roles: [JSON] = []
    @State private var people: [JSON] = []
    @State private var choosing = false
    @State private var problem = ""
    @State private var busy = false

    var body: some View {
        Group {
            if !roles.isEmpty || !people.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    Menu {
                        if !people.isEmpty { Button { choosing = true } label: { Label("Employee view", systemImage: "person") } }
                        Menu("View as role") { ForEach(roles, id: \.role.text) { role in Button(role.role.text) { Task { await start(role) } } } }
                        if session.previewing { Button(role: .destructive) { Task { await session.endPreview() } } label: { Label("Exit preview", systemImage: "xmark") } }
                    } label: {
                        HStack(spacing: 6) { Image(systemName: "eye"); Text(session.previewing ? "Preview: " + session.previewTitle : "View as"); Image(systemName: "chevron.down").font(.caption2) }
                            .font(.subheadline.weight(.semibold)).frame(minHeight: 44)
                    }
                    .disabled(busy)
                    Notice(text: problem, error: true)
                }
            }
        }
        .task(id: session.profileReply?.state) { await load() }
        .sheet(isPresented: $choosing) { PersonPicker(title: "Employee view", people: people.map(Self.person)) { person in Task { await start(person: person) } } }
    }

    /// The preview list says "role" where other lists say "position".
    private static func person(_ row: JSON) -> JSON {
        var fields = row.raw as? [String: Any] ?? [:]
        fields["position"] = row.role.text + (row.disabled.bool ? " (disabled)" : "")
        return JSON(fields)
    }

    private func load() async {
        guard session.profileReply?.state == "ready", roles.isEmpty, let matrix = try? await API.shared.load("/role-permissions-api") else { return }
        roles = matrix.roles.list
        people = (try? await API.shared.load("/employee-preview-api"))?.employees.list ?? []
    }

    private func start(person: JSON) async {
        problem = ""
        if person.disabled.bool { problem = "This employee account is disabled."; return }
        await session.preview(person: person)
    }

    private func start(_ role: JSON) async {
        busy = true
        defer { busy = false }
        problem = ""
        do {
            var rules: [String: JSON] = [:]
            for (page, path) in ["has-form": "/has-page-api/has-form/permissions", "qa": "/has-pbb-api/dashboard/qa-permissions", "qa-flight-schedule": "/has-pbb-api/dashboard/qa-flight-schedule-permissions", "has-pbb-dashboard": "/has-pbb-api/dashboard/page-permissions"] {
                rules[page] = try await API.shared.load(path)
            }
            await session.preview(role: RolePreview(role: role, rules: rules))
        } catch { problem = "The preview could not start. " + error.localizedDescription }
    }
}

struct PreviewBanner: View {
    @EnvironmentObject private var session: Session
    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: "eye.fill")
            Text("Preview as \(session.previewTitle) · Read-only").font(.footnote.weight(.semibold)).lineLimit(2)
            Spacer(minLength: 0)
            Button("Exit") { Task { await session.endPreview() } }.font(.footnote.bold()).foregroundColor(.white).frame(minWidth: 44, minHeight: 36)
        }
        .foregroundColor(.white)
        .padding(.horizontal, 16)
        .background(Color.navy.ignoresSafeArea(edges: .top))
    }
}
