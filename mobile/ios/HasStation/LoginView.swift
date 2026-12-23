import SwiftUI

struct LoginView: View {
    @EnvironmentObject private var session: Session
    @State private var password = ""
    @State private var visible = false
    @FocusState private var focus: Field?
    private enum Field { case email, password }

    var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                Image("Logo").resizable().scaledToFit().frame(width: 170).padding(.top, 24).accessibilityLabel("Hallmark Aviation Services")
                Text("EMPLOYEE PORTAL").font(.caption.bold()).tracking(3).foregroundColor(.navy)
                if case .verify(let state) = session.stage { VerifyPanel(state: state) } else { form }
            }
            .padding(.horizontal, 24)
            .padding(.bottom, 40)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(alignment: .bottom) { SiteImage(name: "login-globe-hd-v2.webp", folder: "/assets/", mode: .fill).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom).clipped().ignoresSafeArea().accessibilityHidden(true) }
        .background(PageBackground())
        .sheet(isPresented: $session.askForCode) { CodeSheet() }
    }

    private var form: some View {
        VStack(spacing: 18) {
            VStack(spacing: 6) {
                Text("Sign in").font(.system(size: 40, weight: .bold)).foregroundColor(.navy)
                Text("Welcome to Hallmark").foregroundColor(.muted)
            }
            Button { Task { await session.signInWithPasskey() } } label: {
                HStack(spacing: 14) {
                    Image(systemName: "faceid").font(.system(size: 30))
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Sign in with Face ID").font(.headline)
                        Text("First time? Sign in below to set it up.").font(.footnote).foregroundColor(.muted)
                    }
                    Spacer()
                }
                .foregroundColor(.navy).padding(14).modifier(InputBox())
            }
            .buttonStyle(.plain).disabled(session.busy)
            HStack { line; Text("OR").font(.footnote).foregroundColor(.muted); line }
            VStack(alignment: .leading, spacing: 8) {
                Text("Email address").font(.footnote.bold()).foregroundColor(.navy)
                TextField("Enter your email address", text: $session.email)
                    .textContentType(.username).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                    .focused($focus, equals: .email).submitLabel(.next).onSubmit { focus = .password }.modifier(InputBox())
                Text("Password").font(.footnote.bold()).foregroundColor(.navy).padding(.top, 6)
                HStack {
                    Group { if visible { TextField("Enter your password", text: $password) } else { SecureField("Enter your password", text: $password) } }
                        .textContentType(.password).textInputAutocapitalization(.never).autocorrectionDisabled()
                        .focused($focus, equals: .password).submitLabel(.go).onSubmit(submit)
                    Button(visible ? "Hide" : "Show") { visible.toggle() }.font(.footnote.weight(.semibold)).frame(minWidth: 44, minHeight: 44)
                }
                .modifier(InputBox())
            }
            Notice(text: session.message, error: session.messageIsError)
            Button(action: submit) { if session.busy { ProgressView().tint(.white) } else { Text("Sign in") } }
                .buttonStyle(FilledButton(colors: [Color(hex: 0x3F78C5), Color(hex: 0x14306F)]))
                .disabled(session.busy || session.email.isEmpty || password.isEmpty)
            Link("Can't Login?", destination: URL(string: API.origin + "/cant-login")!).font(.subheadline.bold()).frame(minHeight: 44)
        }
    }

    private var line: some View { Rectangle().fill(Color(hex: 0xB9CDE6)).frame(height: 1) }

    private func submit() {
        guard !session.busy, !session.email.isEmpty, !password.isEmpty else { return }
        focus = nil
        let entered = password
        password = ""
        Task { await session.signIn(password: entered) }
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
