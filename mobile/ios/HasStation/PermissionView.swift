import SwiftUI

/// People & Access permissions: personal access of one employee, or the defaults of a role.
struct PermissionsView: View {
    var catalog: JSON
    @State private var roles = false
    @State private var query = ""

    var body: some View {
        let words = query.lowercased().split(separator: " ")
        List {
            if catalog.canManageRoles.bool {
                Picker("Set permissions for", selection: $roles) { Text("Employees").tag(false); Text("Role defaults").tag(true) }.pickerStyle(.segmented)
            }
            if roles {
                ForEach(catalog.roles.list.map(\.text), id: \.self) { role in NavigationLink(role) { PermissionEditor(catalog: catalog, path: "/role/", id: role) } }
            } else {
                ForEach(catalog.employees.list.filter { person in
                    let text = JSON.joined(person.name, person.position, person.station, person.account, by: " ").lowercased()
                    return words.allSatisfy { text.contains($0) }
                }) { person in
                    NavigationLink { PermissionEditor(catalog: catalog, path: "/employee/", id: person.id) } label: {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(person.name.text).font(.headline).foregroundColor(.navy)
                            Text(JSON.joined(person.position, person.station, person.account, by: " · ") + (person.protected.bool ? " · Administrator" : person.disabled.bool ? " · Disabled" : "")).font(.footnote).foregroundColor(.muted)
                        }
                    }
                }
            }
        }
        .wavePage()
        .searchBox($query, "Name, position or station")
        .navigationTitle("Permissions").navigationBarTitleDisplayMode(.inline)
    }
}

struct PermissionEditor: View {
    var catalog: JSON
    /// "/employee/" or "/role/"
    var path: String
    var id: String
    @State private var draft: PermissionDraft?
    @State private var scope = Workspace(station: "", account: "")
    @State private var history: [JSON]?
    @State private var reviewing = false
    @State private var adding = false
    @State private var problem = ""
    @State private var message = ""
    @State private var busy = false

    private var features: [PermissionFeature] { catalog.features.list.map(PermissionFeature.init) }
    private var url: String { "/personal-access-api" + path + (id.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? id) }

    var body: some View {
        Form {
            if let draft {
                about(draft)
                if !draft.isRole { accounts(draft) }
                if draft.accounts.contains(scope) { groups(draft) }
                past
            } else if problem.isEmpty { ProgressView() }
            if !problem.isEmpty { Notice(text: problem, error: true) }
        }
        .wavePage()
        .disabled(busy)
        .navigationTitle(draft?.state.name.text ?? "Permissions").navigationBarTitleDisplayMode(.inline)
        .navigationBarBackButtonHidden(draft?.changed == true && draft?.locked == false)
        .toolbar {
            if let draft, draft.changed, !draft.locked {
                ToolbarItem(placement: .cancellationAction) { Button("Discard") { show(draft.state) } }
                ToolbarItem(placement: .confirmationAction) { Button("Review") { reviewing = true } }
            }
        }
        .task { if draft == nil { await load() } }
        .refreshable { if draft?.changed != true { await load() } }
        .sheet(isPresented: $reviewing) { if let draft { NavigationStack { review(draft) } } }
        .sheet(isPresented: $adding) { ScopePicker(options: PermissionDraft.scopes(catalog.accounts).filter { option in draft?.accounts.contains(option) == false }) { option in draft?.add(option); scope = option } }
    }

    @ViewBuilder private func about(_ draft: PermissionDraft) -> some View {
        Section {
            Text(draft.isRole ? "Defaults for every employee with this role, in their assigned accounts. Personal settings stay." : JSON.joined(draft.state.position, JSON("Main account " + draft.main.label), by: " · ")).font(.subheadline).foregroundColor(.navy)
            if draft.state.sharedRoles.exists { Notice(text: "Shared by \(draft.state.sharedRoles.list.map(\.text).joined(separator: " and ")). Changes to either role apply to both.") }
            let note = warning(draft)
            if !note.isEmpty { Label(note, systemImage: "exclamationmark.triangle.fill").font(.footnote).foregroundColor(.amber) }
            if !message.isEmpty { Label(message, systemImage: "checkmark.circle.fill").font(.footnote).foregroundColor(.good) }
        }
    }

    private func warning(_ draft: PermissionDraft) -> String {
        let state = draft.state
        if !draft.readOnlyReason.isEmpty { return draft.readOnlyReason }
        if draft.isRole { return "" }
        if state.protected.bool { return "Administrator access is protected. Personal permissions cannot change administrator access." }
        if state.disabled.bool { return "This employee account is disabled or pending. Enable the account before assigning permissions." }
        if state.needsReview.bool { return "This employee’s position or affiliation changed. Existing personal access is suspended until you review and save it again." }
        if !state.migrationNotice.text.isEmpty { return state.migrationNotice.text }
        return state.configured.bool ? "" : "Saving will activate personal access for the listed accounts. Review existing access before continuing."
    }

    private func accounts(_ draft: PermissionDraft) -> some View {
        Section {
            Picker("Account", selection: $scope) { ForEach(draft.accounts, id: \.self) { Text($0.label + ($0 == draft.main ? " · Main" : "")).tag($0) } }.pickerStyle(.navigationLink)
            if !draft.delegated, !draft.locked {
                Button("Add account") { adding = true }
                if draft.accounts.contains(scope) { Button("Remove \(scope.label)", role: .destructive) { self.draft?.remove(scope); scope = self.draft?.accounts.first ?? scope } }
            }
        } header: { Text("Station / Account") } footer: { Text("Each account has its own permissions. Adding an account does not copy permissions.") }
    }

    private func groups(_ draft: PermissionDraft) -> some View {
        // Finance is not part of the app (LAKE). Its saved settings stay in the draft and are sent back unchanged.
        let names = draft.features.reduce(into: [String]()) { if !$0.contains($1.group), $1.group != "Finance" { $0.append($1.group) } }
        return ForEach(names, id: \.self) { name in
            let members = draft.features.filter { $0.group == name }
            Section {
                ForEach(members, id: \.key) { feature in row(feature, draft) }
            } header: {
                HStack {
                    Text(name)
                    Spacer()
                    let open = members.filter { draft.canChange($0.key, scope) && !draft.access($0.key, scope).allowed }.map(\.key)
                    if !open.isEmpty { Button("Allow all") { change(open, true) }.font(.caption) }
                }
            }
        }
    }

    private func row(_ feature: PermissionFeature, _ draft: PermissionDraft) -> some View {
        let access = draft.access(feature.key, scope), editable = draft.canChange(feature.key, scope)
        return VStack(alignment: .leading, spacing: 4) {
            Toggle(feature.label, isOn: Binding(get: { access.allowed }, set: { change([feature.key], $0) })).foregroundColor(.navy).disabled(!editable)
            if !feature.description.isEmpty { Text(feature.description).font(.caption).foregroundColor(.muted) }
            if !draft.isRole {
                HStack {
                    Text(access.source).font(.caption.weight(.semibold)).foregroundColor(access.source == "Explicitly blocked" ? .bad : access.source == "Personal grant" ? .good : .muted)
                    Spacer()
                    if editable, draft.rule(feature.key, scope) != nil { Button("Use role default") { change([feature.key], nil) }.font(.caption).buttonStyle(.borderless) }
                }
            }
        }
    }

    private var past: some View {
        Section {
            DisclosureGroup("Permission history") {
                if let history {
                    if history.isEmpty { Text("No permission changes recorded.").foregroundColor(.muted) }
                    ForEach(Array(history.enumerated()), id: \.offset) { _, event in
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Revision \(event.revision.int) · \(event.at.pacificTime)").font(.subheadline).foregroundColor(.navy)
                            Text(event.actor.text).font(.footnote).foregroundColor(.muted)
                        }
                    }
                } else { ProgressView().task { await loadHistory() } }
            }
        }
    }

    private func review(_ draft: PermissionDraft) -> some View {
        List {
            Section { ForEach(Array(draft.summary.enumerated()), id: \.offset) { _, line in Text(line).foregroundColor(.navy) } } footer: {
                Text(draft.isRole ? "These changes apply to all employees with this role. Personal overrides remain." : "These settings apply only to the selected employee. Other employees with the same position are unchanged.")
            }
            if !draft.isRole, draft.grantsNothing { Notice(text: "This employee will have no access to the registered features.", error: true) }
            if !problem.isEmpty { Notice(text: problem, error: true) }
        }
        .wavePage()
        .disabled(busy)
        .navigationTitle("Review changes").navigationBarTitleDisplayMode(.inline)
        .interactiveDismissDisabled(busy)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Back") { reviewing = false } }
            ToolbarItem(placement: .confirmationAction) { if busy { ProgressView() } else { Button("Save") { Task { await save(draft) } } } }
        }
    }

    private func change(_ keys: [String], _ allow: Bool?) {
        message = ""
        problem = draft?.set(keys, allow, in: scope) == true ? "" : "You can only change permissions you hold in this account."
    }

    private func show(_ state: JSON) {
        let next = PermissionDraft(state: state, features: features)
        draft = next
        problem = ""
        if !next.accounts.contains(scope) { scope = next.accounts.contains(next.main) ? next.main : next.accounts.first ?? next.main }
    }

    private func load() async {
        do { show(try await API.shared.load(url)) } catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func loadHistory() async {
        do { history = try await API.shared.load(url + "/audit").events.list } catch { if !Task.isCancelled { problem = error.localizedDescription; history = [] } }
    }

    private func save(_ draft: PermissionDraft) async {
        busy = true
        defer { busy = false }
        problem = ""
        do {
            show(try await API.shared.load("/personal-access-api" + (draft.isRole ? "/roles" : ""), body: draft.body(registryVersion: catalog.registryVersion.raw ?? "")))
            history = nil
            reviewing = false
            message = draft.isRole ? "Saved for all employees with this role." : "Saved. Personal permissions are active."
        } catch { problem = error.localizedDescription }
    }
}

/// Finds one station and account in a long list.
struct ScopePicker: View {
    @Environment(\.dismiss) private var dismiss
    var options: [Workspace]
    var picked: (Workspace) -> Void
    @State private var query = ""

    var body: some View {
        NavigationStack {
            List(options.filter { query.isEmpty || $0.label.localizedCaseInsensitiveContains(query) }, id: \.self) { option in Button(option.label) { picked(option); dismiss() } }
                .searchBox($query, "Station or account")
                .navigationTitle("Add account").navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        }
    }
}

// MARK: - Who may open a page

/// Shown only to administrators: the server refuses the rules to everyone else.
struct PagePermissionButton: ViewModifier {
    var title: String
    var path: String
    @State private var rules: JSON?
    @State private var editing = false

    func body(content: Content) -> some View {
        content
            // No toolbar item at all without the right: an empty one still draws a glass circle.
            .toolbar { if rules != nil { ToolbarItem(placement: .navigationBarTrailing) { Button { editing = true } label: { Image(systemName: "lock.shield") }.accessibilityLabel("Page permissions") } } }
            .task { if rules == nil { rules = try? await API.shared.load(path) } }
            .sheet(isPresented: $editing) { NavigationStack { PagePermissionForm(title: title, path: path) } }
    }
}

private struct PagePermissionForm: View {
    @Environment(\.dismiss) private var dismiss
    var title: String
    var path: String
    @State private var reply: JSON?
    @State private var restricted = false
    @State private var roles: Set<String> = []
    @State private var problem = ""
    @State private var busy = false

    var body: some View {
        Form {
            if let reply {
                Section { Toggle("Restrict page by Role", isOn: $restricted) } footer: { Text("Administrators retain access. Business actions still require role permissions.") }
                if restricted {
                    Section("Roles with page access") {
                        ForEach(reply.roleOptions.list.map(\.text), id: \.self) { role in
                            Toggle(role, isOn: Binding(get: { roles.contains(role) }, set: { if $0 { roles.insert(role) } else { roles.remove(role) } }))
                        }
                    }
                }
            } else if problem.isEmpty { ProgressView() }
            if !problem.isEmpty { Notice(text: problem, error: true) }
        }
        .wavePage()
        .disabled(busy)
        .navigationTitle(title).navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) { Button("Save") { Task { await save() } }.disabled(busy || reply == nil) }
        }
        .task { await load() }
    }

    private func load() async {
        do {
            let latest = try await API.shared.load(path)
            reply = latest
            restricted = latest.restricted.bool
            roles = Set(latest.roles.list.map(\.text))
        } catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func save() async {
        busy = true
        defer { busy = false }
        problem = ""
        do {
            _ = try await API.shared.load(path, body: ["revision": reply?.revision.int ?? 0, "restricted": restricted, "roles": roles.sorted(), "members": [String](), "accounts": [String]()])
            dismiss()
        } catch { problem = error.localizedDescription }
    }
}
