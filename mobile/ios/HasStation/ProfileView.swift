import SwiftUI
import PhotosUI

struct ProfileView: View {
    @Environment(\.tabShown) private var shown
    @EnvironmentObject private var session: Session
    @State private var editing = false
    @State private var askSignOut = false
    @State private var showSecurity = false
    @State private var changingPassword = false
    @ObservedObject private var push = Push.shared

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack {
                    Text("Profile").font(.title.bold()).foregroundColor(.navy)
                    Spacer()
                    Avatar(profile: session.profile, size: 44)
                }
                if let profile = session.profile {
                    HStack(spacing: 16) {
                        Avatar(profile: profile, size: 84)
                        VStack(alignment: .leading, spacing: 4) {
                            Text(profile.shortName).font(.title2.bold()).foregroundColor(.navy)
                            if profile.name != profile.shortName { Text(profile.name ?? "").font(.subheadline).foregroundColor(.navy) }
                            Text([profile.station, profile.account].compactMap { $0 }.joined(separator: " / ")).font(.footnote).foregroundColor(.muted)
                            if let position = profile.position { Text(position).font(.footnote).foregroundColor(.muted) }
                        }
                    }
                    .card()
                    HStack(spacing: 12) {
                        ChangePhotoButton(profile: profile)
                        Button { changingPassword = true } label: { Label("Change password", systemImage: "key.fill").lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth: .infinity) }.buttonStyle(OutlineButton())
                    }
                    // The password belongs to the person signed in, not to the employee shown.
                    .disabled(session.previewing)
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
                    // The website's own support chat.
                    Link("Contact support", destination: URL(string: "https://wa.me/16268891216")!).padding(.leading, 12)
                    Spacer()
                    Text("Version \(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "") (\(Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? ""))").foregroundColor(.muted)
                }
                .font(.footnote)
            }
            .padding(16)
        }
        // Without a navigation bar a scrolled page would run under the clock.
        .clipped()
        .refreshable { await session.loadProfile() }
        .background(PageBackground())
        .sheet(isPresented: $showSecurity) {
            NavigationStack { SecurityView().toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { showSecurity = false } } } }
        }
        .sheet(isPresented: $changingPassword) { NavigationStack { ChangePasswordView() } }
        .sheet(isPresented: $editing) { if let profile = session.profile { ProfileEditor(profile: profile) } }
        .confirmationDialog("Sign out of HAS-Station?", isPresented: $askSignOut, titleVisibility: .visible) { Button("Sign out", role: .destructive) { Task { await session.signOut() } } }
    }

    private func contact(_ profile: Profile) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Contact").font(.headline).foregroundColor(.navy)
            row("Nickname", profile.nickname)
            HiddenEmail(title: "Company email", email: profile.companyEmail ?? "")
            HiddenEmail(title: "Personal email", email: profile.email ?? "")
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

/// An email that stays hidden until it is tapped, and hides again with another tap.
private struct HiddenEmail: View {
    var title: String
    var email: String
    @State private var shown = false

    var body: some View {
        Button { shown.toggle() } label: {
            HStack(spacing: 8) {
                Text(title).foregroundColor(.muted).fixedSize()
                Spacer(minLength: 12)
                Text(email.isEmpty ? "—" : shown ? email : "***").foregroundColor(.navy).lineLimit(1).minimumScaleFactor(0.6)
                if !email.isEmpty { Image(systemName: shown ? "eye.slash" : "eye").foregroundColor(.brand) }
            }
            .font(.subheadline).frame(minHeight: 32).contentShape(Rectangle())
        }
        .buttonStyle(.plain).disabled(email.isEmpty)
        .accessibilityLabel(email.isEmpty ? "\(title), none" : shown ? "\(title), \(email)" : "\(title), hidden").accessibilityHint(shown ? "Hides the email" : "Shows the email")
    }
}

/// Takes, chooses or removes the profile photo and saves it at once.
private struct ChangePhotoButton: View {
    @EnvironmentObject private var session: Session
    private struct Shot: Identifiable { let id = UUID(); var image: UIImage }
    var profile: Profile
    @State private var asking = false
    @State private var choosing = false
    @State private var picked: PhotosPickerItem?
    @State private var camera = false
    @State private var cropping: Shot?
    @State private var problem = ""
    @State private var busy = false

    var body: some View {
        Button { asking = true } label: {
            Group { if busy { ProgressView() } else { Label("Change photo", systemImage: "camera.fill").lineLimit(1).minimumScaleFactor(0.7) } }.frame(maxWidth: .infinity)
        }
        .buttonStyle(OutlineButton()).disabled(busy)
        .confirmationDialog("Profile photo", isPresented: $asking, titleVisibility: .visible) {
            if Camera.available { Button("Take photo") { camera = true } }
            Button("Choose photo") { choosing = true }
            if !(profile.avatar ?? "").isEmpty { Button("Remove photo", role: .destructive) { Task { await save(nil) } } }
        }
        .photosPicker(isPresented: $choosing, selection: $picked, matching: .images)
        .fullScreenCover(isPresented: $camera) { Camera { image in
            camera = false
            // The crop page can only open once the camera has closed.
            if let image { Task { try? await Task.sleep(nanoseconds: 700_000_000); cropping = Shot(image: image) } }
        }.ignoresSafeArea() }
        .sheet(item: $cropping) { shot in NavigationStack { PhotoCrop(image: shot.image) { photo in Task { await save(photo) } } } }
        .onChange(of: picked) { item in
            guard let item else { return }
            Task { if let data = try? await item.loadTransferable(type: Data.self), let image = UIImage(data: data) { cropping = Shot(image: image) } else { problem = "Unable to open this photo. Please choose another one." }; picked = nil }
        }
        .alert(problem, isPresented: Binding(get: { !problem.isEmpty }, set: { if !$0 { problem = "" } })) { Button("OK") {} }
    }

    /// nil removes the photo.
    private func save(_ photo: UIImage?) async {
        busy = true
        defer { busy = false }
        do {
            var avatar = ""
            if let photo {
                guard let data = Photo.dataURL(photo, side: 512, limit: 2_000_000) else { throw APIError(message: "Unable to use this photo. Please choose another one.") }
                avatar = data
            }
            try await session.saveProfile(nickname: profile.nickname ?? "", email: profile.email ?? "", avatar: avatar)
        } catch { problem = error.localizedDescription }
    }
}

private struct ProfileEditor: View {
    @EnvironmentObject private var session: Session
    @Environment(\.dismiss) private var dismiss
    var profile: Profile
    @State private var nickname = ""
    @State private var email = ""
    @State private var problem = ""
    @State private var busy = false

    var body: some View {
        NavigationStack {
            Form {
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
    }

    private func save() async {
        busy = true
        defer { busy = false }
        do {
            try await session.saveProfile(nickname: nickname, email: email.trimmingCharacters(in: .whitespacesAndNewlines), avatar: nil)
            dismiss()
        } catch { problem = error.localizedDescription }
    }
}

/// Move and zoom a photo until the face fits the frame; the website keeps square photos.
struct PhotoCrop: View {
    @Environment(\.dismiss) private var dismiss
    var image: UIImage
    var done: (UIImage) -> Void
    @State private var zoom: CGFloat = 1
    @State private var offset = CGSize.zero
    @GestureState private var pinch: CGFloat = 1
    @GestureState private var drag = CGSize.zero
    private let side: CGFloat = 300

    private var scale: CGFloat { min(5, max(1, zoom * pinch)) }
    private var place: CGSize { limited(CGSize(width: offset.width + drag.width, height: offset.height + drag.height), scale) }

    /// The picture at this zoom, always covering the frame.
    private func size(_ scale: CGFloat) -> CGSize {
        let ratio = side / max(1, min(image.size.width, image.size.height)) * scale
        return CGSize(width: image.size.width * ratio, height: image.size.height * ratio)
    }
    private func limited(_ move: CGSize, _ scale: CGFloat) -> CGSize {
        let full = size(scale), x = (full.width - side) / 2, y = (full.height - side) / 2
        return CGSize(width: min(x, max(-x, move.width)), height: min(y, max(-y, move.height)))
    }

    var body: some View {
        let full = size(scale)
        VStack(spacing: 20) {
            Text("Move and zoom the photo to fit your face inside the frame.").font(.subheadline).foregroundColor(.muted).multilineTextAlignment(.center)
            Image(uiImage: image).resizable().frame(width: full.width, height: full.height).offset(place)
                .frame(width: side, height: side).clipped().contentShape(Rectangle())
                .overlay(Circle().stroke(Color.white, lineWidth: 3))
                .clipShape(RoundedRectangle(cornerRadius: 16))
                .gesture(DragGesture().updating($drag) { value, state, _ in state = value.translation }.onEnded { value in
                    offset = limited(CGSize(width: offset.width + value.translation.width, height: offset.height + value.translation.height), zoom)
                })
                .simultaneousGesture(MagnificationGesture().updating($pinch) { value, state, _ in state = value }.onEnded { value in resize(zoom * value) })
                .accessibilityLabel("Photo crop preview")
            HStack {
                Image(systemName: "minus.magnifyingglass")
                Slider(value: Binding(get: { zoom }, set: { resize($0) }), in: 1...5).accessibilityLabel("Zoom")
                Image(systemName: "plus.magnifyingglass")
            }
            .foregroundColor(.muted)
            Button("Reset") { zoom = 1; offset = .zero }
            Spacer()
        }
        .padding(20)
        .frame(maxWidth: .infinity)
        .background(PageBackground())
        .navigationTitle("Crop photo").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) { Button("Use photo") { done(cut()); dismiss() } }
        }
        .interactiveDismissDisabled()
    }

    /// Zooming keeps the middle of the frame where it is.
    private func resize(_ value: CGFloat) {
        let next = min(5, max(1, value)), ratio = next / zoom
        zoom = next
        offset = limited(CGSize(width: offset.width * ratio, height: offset.height * ratio), next)
    }

    private func cut() -> UIImage {
        let output: CGFloat = 512, ratio = output / side, full = size(zoom), move = limited(offset, zoom)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        return UIGraphicsImageRenderer(size: CGSize(width: output, height: output), format: format).image { _ in
            let width = full.width * ratio, height = full.height * ratio
            image.draw(in: CGRect(x: (output - width) / 2 + move.width * ratio, y: (output - height) / 2 + move.height * ratio, width: width, height: height))
        }
    }
}
