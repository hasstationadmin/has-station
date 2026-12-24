import SwiftUI
import PhotosUI

struct ProfileView: View {
    @Environment(\.tabShown) private var shown
    @EnvironmentObject private var session: Session
    @State private var editing = false
    @State private var askSignOut = false
    @State private var showSecurity = false
    @ObservedObject private var push = Push.shared

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Profile").font(.title.bold()).foregroundColor(.navy)
                if let profile = session.profile {
                    HStack(spacing: 16) {
                        Avatar(profile: profile, size: 84)
                        VStack(alignment: .leading, spacing: 4) {
                            Text(profile.shortName).font(.title2.bold()).foregroundColor(.navy)
                            Text(profile.name ?? "").font(.subheadline).foregroundColor(.navy)
                            Text([profile.station, profile.account].compactMap { $0 }.joined(separator: " / ")).font(.footnote).foregroundColor(.muted)
                            if let position = profile.position { Text(position).font(.footnote).foregroundColor(.muted) }
                        }
                    }
                    .card()
                    contact(profile)
                    pbb(profile)
                    Button("Edit profile") { editing = true }.buttonStyle(FilledButton())
                } else if session.profileReply?.state == "external" {
                    Notice(text: "External employee account. No employee ID verification is required.").card()
                } else if !session.profileError.isEmpty {
                    LoadProblem(text: session.profileError) { Task { await session.loadProfile() } }
                } else { ProgressView().frame(maxWidth: .infinity, minHeight: 160) }
                VStack(alignment: .leading, spacing: 8) {
                    Toggle("Notifications", isOn: Binding(get: { push.isOn }, set: { on in Task { await push.turn(on) } })).foregroundColor(.navy)
                    if push.wanted, push.allowed == false { Text("Allow notifications for HAS-Station in iPhone Settings.").font(.footnote).foregroundColor(.muted) }
                    if !push.problem.isEmpty { Notice(text: push.problem, error: true) }
                }
                .card()
                .task(id: shown) { if shown { await push.refresh() } }
                Button { showSecurity = true } label: { Text("Sign-in & security").frame(maxWidth: .infinity) }.buttonStyle(OutlineButton())
                Button { askSignOut = true } label: { Text("Sign out").foregroundColor(.bad).frame(maxWidth: .infinity) }.buttonStyle(OutlineButton())
                HStack {
                    Button("Privacy Notice") { session.link = .privacy }
                    Spacer()
                    Text("Version \(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "") (\(Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? ""))").foregroundColor(.muted)
                }
                .font(.footnote)
            }
            .padding(16)
        }
        .refreshable { await session.loadProfile() }
        .background(PageBackground())
        .sheet(isPresented: $showSecurity) {
            NavigationStack { SecurityView().toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { showSecurity = false } } } }
        }
        .sheet(isPresented: $editing) { if let profile = session.profile { ProfileEditor(profile: profile) } }
        .confirmationDialog("Sign out of HAS-Station?", isPresented: $askSignOut, titleVisibility: .visible) { Button("Sign out", role: .destructive) { Task { await session.signOut() } } }
    }

    private func contact(_ profile: Profile) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Contact").font(.headline).foregroundColor(.navy)
            row("Company email", profile.companyEmail)
            row("Personal email", profile.email)
            row("Phone", profile.phone)
        }
        .card()
    }

    private func pbb(_ profile: Profile) -> some View {
        let lax = profile.station == "LAX", today = Self.today
        let missing = [(profile.pbbId, profile.pbbExpiry)] + (lax ? [(profile.pbbMscId, profile.pbbMscExpiry)] : [])
        return VStack(alignment: .leading, spacing: 12) {
            Text("PBB Information").font(.headline).foregroundColor(.navy)
            row(lax ? "TBIT PBB ID" : "PBB ID", profile.pbbId)
            expiry("Valid through", profile.pbbExpiry, today)
            if lax {
                row("MSC PBB ID", profile.pbbMscId)
                expiry("MSC valid through", profile.pbbMscExpiry, today)
            }
            if missing.contains(where: { ($0.0 ?? "").isEmpty || ($0.1 ?? "").isEmpty }) {
                Text("Please contact your business manager or supervisor to enter your PBB information").font(.footnote).foregroundColor(.amber)
            }
        }
        .card()
    }

    private static var today: String {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.timeZone = TimeZone(identifier: "America/Los_Angeles")
        format.dateFormat = "yyyy-MM-dd"
        return format.string(from: Date())
    }

    @ViewBuilder private func expiry(_ title: String, _ date: String?, _ today: String) -> some View {
        let state = PBBLicenses.status(date ?? "", today: today)
        row(title, date, color: state == "expired" ? .bad : state == "warning" ? .amber : .navy)
        if state == "expired" { Text("PBB qualification expired — cannot drive PBB.").font(.footnote).foregroundColor(.bad) }
        if state == "warning" { Text("PBB qualification expires in less than 1 month.").font(.footnote).foregroundColor(.amber) }
    }

    private func row(_ title: String, _ value: String?, color: Color = .navy) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title).foregroundColor(.muted).fixedSize()
            Spacer(minLength: 12)
            Text(value.flatMap { $0.isEmpty ? nil : $0 } ?? "—").foregroundColor(color).lineLimit(1).minimumScaleFactor(0.6).textSelection(.enabled)
        }
        .font(.subheadline)
    }
}

private struct ProfileEditor: View {
    @EnvironmentObject private var session: Session
    @Environment(\.dismiss) private var dismiss
    var profile: Profile
    @State private var nickname = ""
    @State private var email = ""
    @State private var picked: PhotosPickerItem?
    @State private var photo: UIImage?
    @State private var removed = false
    @State private var camera = false
    @State private var problem = ""
    @State private var busy = false

    var body: some View {
        NavigationStack {
            Form {
                Section("Photo") {
                    HStack { Spacer(); Avatar(profile: removed ? nil : profile, size: 110, override: photo); Spacer() }
                    if Camera.available { Button("Take photo") { camera = true } }
                    PhotosPicker("Choose photo", selection: $picked, matching: .images)
                    if photo != nil || !removed && !(profile.avatar ?? "").isEmpty { Button("Remove photo", role: .destructive) { photo = nil; removed = true } }
                }
                Section("Nickname") { TextField("Nickname", text: $nickname) }
                Section("Personal email") { TextField("Personal email", text: $email).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled() }
                if !problem.isEmpty { Notice(text: problem, error: true) }
            }
            .wavePage()
            .navigationTitle("Edit profile").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Save") { Task { await save() } } }
            }
            .disabled(busy)
        }
        .interactiveDismissDisabled(busy)
        .onAppear { nickname = profile.nickname ?? ""; email = profile.email ?? "" }
        .fullScreenCover(isPresented: $camera) { Camera { image in if let image { use(image) }; camera = false }.ignoresSafeArea() }
        .onChange(of: picked) { item in
            Task { if let data = try? await item?.loadTransferable(type: Data.self), let image = UIImage(data: data) { use(image) } }
        }
    }

    /// The website keeps square photos, so the middle of the picture is used.
    private func use(_ image: UIImage) {
        let side = min(image.size.width, image.size.height)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        photo = UIGraphicsImageRenderer(size: CGSize(width: 512, height: 512), format: format).image { _ in
            let ratio = 512 / side, width = image.size.width * ratio, height = image.size.height * ratio
            image.draw(in: CGRect(x: (512 - width) / 2, y: (512 - height) / 2, width: width, height: height))
        }
        removed = false
    }

    private func save() async {
        busy = true
        defer { busy = false }
        do {
            let avatar = photo.flatMap { Photo.dataURL($0, side: 512, limit: 2_000_000) } ?? (removed ? "" : nil)
            try await session.saveProfile(nickname: nickname, email: email.trimmingCharacters(in: .whitespacesAndNewlines), avatar: avatar)
            dismiss()
        } catch { problem = error.localizedDescription }
    }
}
