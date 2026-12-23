import SwiftUI

struct LoginView: View {
    @EnvironmentObject private var session: Session
    @State private var password = ""
    @State private var visible = false
    @FocusState private var focus: Field?
    private enum Field { case email, password }

    /// The same page as the website on a phone: the form on top, the globe below it.
    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                Image("Logo").resizable().scaledToFit().frame(width: 156).padding(.top, 20).accessibilityLabel("Hallmark Aviation Services")
                HStack(spacing: 18) {
                    shortLine
                    Text("EMPLOYEE PORTAL").font(.system(size: 10, weight: .bold)).tracking(2.6).foregroundColor(Self.ink).fixedSize()
                    shortLine
                }
                .padding(.top, 30)
                if case .verify(let state) = session.stage { VerifyPanel(state: state).padding(.top, 24) } else { form }
            }
            .padding(.horizontal, 22)
            .padding(.bottom, 330)
            .frame(maxWidth: .infinity)
            .background(alignment: .bottom) { globe }
        }
        .scrollDismissesKeyboard(.interactively)
        .background(LinearGradient(stops: [.init(color: Color(hex: 0xEEF5FF), location: 0), .init(color: Color(hex: 0xD8E7FF), location: 0.3), .init(color: Color(hex: 0xEDF4FF), location: 0.6), .init(color: Color(hex: 0x1C5A9E), location: 1)], startPoint: .top, endPoint: .bottom).ignoresSafeArea())
        .sheet(isPresented: $session.askForCode) { CodeSheet() }
    }

    private static let ink = Color(hex: 0x15306F)

    private var globe: some View {
        GeometryReader { area in
            // The picture is centered a little right of its middle, as on the website.
            SiteImage(name: "login-hallmark-network-v2.webp", folder: "/assets/", mode: .fill)
                .frame(width: 690, height: 460)
                .offset(x: area.size.width / 2 - 690 * 0.57)
        }
        .frame(height: 460)
        .clipped()
        .mask(LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .black, location: 0.32)], startPoint: .top, endPoint: .bottom))
        .accessibilityHidden(true)
    }

    private var form: some View {
        VStack(spacing: 0) {
            Text("Sign in").font(.system(size: 44, weight: .bold)).tracking(-1.5).foregroundColor(Color(hex: 0x122B69)).padding(.top, 12).accessibilityAddTraits(.isHeader)
            Text("Welcome to Hallmark").font(.system(size: 16)).foregroundColor(.muted).padding(.top, 4)
            Button { Task { await session.signInWithPasskey() } } label: {
                HStack(spacing: 13) {
                    Image(systemName: "faceid").font(.system(size: 29, weight: .light)).foregroundColor(Color(hex: 0x1D5CB8)).frame(width: 34)
                    Rectangle().fill(Color(hex: 0xB8CFEA)).frame(width: 1, height: 52)
                    VStack(alignment: .leading, spacing: 3) {
                        Text("Face ID / device passcode").font(.system(size: 14.5, weight: .bold)).foregroundColor(Self.ink)
                        Text("Use your passkey with Face ID, Touch ID, or your device passcode.").font(.system(size: 11.5)).foregroundColor(.muted).multilineTextAlignment(.leading)
                    }
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, 14).frame(minHeight: 78)
                .background(LinearGradient(colors: [Color(hex: 0xEDF5FF), Color(hex: 0xD6E6FC)], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Color.white, lineWidth: 2))
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).inset(by: -1).stroke(Color(hex: 0xB8CFEA), lineWidth: 1))
                .shadow(color: Color.navy.opacity(0.1), radius: 9, y: 4)
            }
            .buttonStyle(.plain).disabled(session.busy).padding(.top, 28)
            HStack(spacing: 20) { line; Text("OR").font(.system(size: 11)).foregroundColor(.muted); line }.padding(.top, 22)
            VStack(alignment: .leading, spacing: 7) {
                label("Email address")
                HStack(spacing: 10) {
                    Image(systemName: "person").foregroundColor(.muted).frame(width: 20)
                    TextField("Enter your email address", text: $session.email)
                        .textContentType(.username).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                        .focused($focus, equals: .email).submitLabel(.next).onSubmit { focus = .password }
                }
                .modifier(LoginField())
                label("Password").padding(.top, 10)
                HStack(spacing: 10) {
                    Image(systemName: "lock").foregroundColor(.muted).frame(width: 20)
                    Group { if visible { TextField("Enter your password", text: $password) } else { SecureField("Enter your password", text: $password) } }
                        .textContentType(.password).textInputAutocapitalization(.never).autocorrectionDisabled()
                        .focused($focus, equals: .password).submitLabel(.go).onSubmit(submit)
                    Button { visible.toggle() } label: { Label(visible ? "Hide" : "Show", systemImage: visible ? "eye.slash" : "eye").font(.system(size: 12)).foregroundColor(Self.ink) }
                        .frame(minHeight: 44).accessibilityLabel(visible ? "Hide password" : "Show password")
                }
                .modifier(LoginField())
            }
            .padding(.top, 18)
            if !session.message.isEmpty { Notice(text: session.message, error: session.messageIsError).padding(.top, 12) }
            Button(action: submit) { if session.busy { ProgressView().tint(.white) } else { Text("Sign in") } }
                .buttonStyle(FilledButton(colors: [Color(hex: 0x4A83CC), Color(hex: 0x173F86), Color(hex: 0x12296A)]))
                .allowsHitTesting(!session.busy).padding(.top, 22)
            Rectangle().fill(Color(hex: 0xC5D8F0)).frame(height: 1).padding(.top, 26)
            HStack {
                Button { session.link = .setup } label: {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("First time here?").font(.system(size: 11)).foregroundColor(.muted)
                        Text("Enter setup code").font(.system(size: 13, weight: .bold)).foregroundColor(Self.ink)
                    }
                    .frame(minHeight: 44)
                }
                Spacer()
                Button { session.link = .help } label: {
                    HStack(spacing: 16) {
                        Image(systemName: "headphones").font(.system(size: 22)).foregroundColor(.brand)
                        Text("Can't Login?").font(.system(size: 13, weight: .bold)).foregroundColor(Self.ink)
                    }
                    .frame(minHeight: 44)
                }
            }
            .padding(.top, 18)
            HStack(alignment: .firstTextBaseline, spacing: 9) {
                Image(systemName: "lock").font(.system(size: 12))
                VStack(alignment: .leading, spacing: 5) {
                    Text("Company employee access")
                    Button { session.link = .privacy } label: { Text("Privacy Notice").underline() }
                }
            }
            .font(.system(size: 11)).foregroundColor(.muted).tint(.muted).padding(.top, 12)
        }
    }

    private func label(_ text: String) -> some View { Text(text).font(.system(size: 12, weight: .semibold)).foregroundColor(Color(hex: 0x193C74)) }
    private var shortLine: some View { Rectangle().fill(Color(hex: 0x9DB9DD)).frame(width: 32, height: 1) }
    private var line: some View { Rectangle().fill(Color(hex: 0xB9CDE6)).frame(height: 1) }

    private func submit() {
        guard !session.busy, !session.email.isEmpty, !password.isEmpty else { return }
        focus = nil
        let entered = password
        password = ""
        Task { await session.signIn(password: entered) }
    }
}

private struct LoginField: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(.horizontal, 14).frame(height: 48)
            .background(Color.white.opacity(0.46), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Color(hex: 0xB8CFEA), lineWidth: 1))
    }
}

/// After the password: Face ID, a new passkey, or a code by email.
private struct VerifyPanel: View {
    @EnvironmentObject private var session: Session
    var state: SignInState

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Verify it's you").font(.title2.bold()).foregroundColor(.navy)
            Text("Your password is correct. Choose one more step to finish signing in.").font(.subheadline).foregroundColor(.muted)
            if state.enrolled == true { Button { Task { await session.usePasskey() } } label: { Label("Continue with Face ID", systemImage: "faceid") }.buttonStyle(FilledButton()) }
            if state.canCreatePasskey { Button("Set up Face ID on this iPhone") { Task { await session.createPasskey(state) } }.buttonStyle(FilledButton()) }
            if state.emailCodeAvailable == true { Button { Task { await session.sendCode() } } label: { Text("Email me a verification code").frame(maxWidth: .infinity) }.buttonStyle(OutlineButton()) }
            Notice(text: session.message, error: session.messageIsError)
            Button("Back to sign in") { Task { await session.signOut() } }.frame(maxWidth: .infinity, minHeight: 44)
        }
        .disabled(session.busy)
        .card()
    }
}

private struct CodeSheet: View {
    @EnvironmentObject private var session: Session
    @State private var code = ""
    @FocusState private var typing: Bool

    var body: some View {
        VStack(spacing: 18) {
            Text("Enter verification code").font(.title2.bold()).foregroundColor(.navy)
            Text("We sent a 6-digit code to your email. It can take a minute to arrive. Check spam too.").font(.subheadline).foregroundColor(.muted).multilineTextAlignment(.center)
            TextField("000000", text: $code)
                .font(.system(size: 34, weight: .bold, design: .monospaced)).multilineTextAlignment(.center)
                .keyboardType(.numberPad).textContentType(.oneTimeCode).focused($typing).modifier(InputBox()).accessibilityLabel("6-digit verification code")
                .onChange(of: code) { text in
                    let digits = String(text.filter { $0.isASCII && $0.isNumber }.prefix(6))
                    if digits != text { code = digits }
                }
            Notice(text: session.codeMessage)
            Button("Verify and sign in") { Task { await session.verify(code: code) } }.buttonStyle(FilledButton()).disabled(code.count != 6 || session.busy)
            Button("Send a new code") { code = ""; Task { await session.sendCode() } }.buttonStyle(OutlineButton()).disabled(session.busy)
            Button("Cancel") { session.askForCode = false }.frame(minHeight: 44)
            Spacer()
        }
        .padding(24).padding(.top, 12)
        .onAppear { typing = true }
        .presentationDetents([.large])
    }
}
