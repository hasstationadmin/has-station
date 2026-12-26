import SwiftUI
import UIKit
import UIKit.UIGestureRecognizerSubclass

extension Color {
    init(hex: UInt32) {
        self.init(red: Double(hex >> 16 & 255) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255)
    }
    static let navy = Color(hex: 0x0A2149)
    static let muted = Color(hex: 0x52657F)
    static let brand = Color(hex: 0x1B56B3)
    static let line = Color(hex: 0xD5E2F1)
    static let good = Color(hex: 0x0A8F5C)
    static let bad = Color(hex: 0xC62839)
    static let amber = Color(hex: 0xB45309)
}

/// The pale blue waves behind every page. The picture is placed by the whole screen, so a page and the bar below it show one picture.
struct PageBackground: View {
    var picture = "PageWaves"

    var body: some View {
        GeometryReader { area in
            let place = area.frame(in: .global), screen = UIScreen.main.bounds.size
            Image(picture).resizable().scaledToFill()
                .frame(width: screen.width, height: screen.height).clipped()
                .offset(x: -place.minX, y: -place.minY)
        }
        .background(Color(hex: 0xE6EFFA))
        .clipped()
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }
}

struct Card: ViewModifier {
    var padding: CGFloat = 18
    private let fill = LinearGradient(colors: [.white.opacity(0.86), Color(hex: 0xF3F8FF).opacity(0.7)], startPoint: .topLeading, endPoint: .bottomTrailing)
    func body(content: Content) -> some View {
        content
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background { RoundedRectangle(cornerRadius: 22, style: .continuous).fill(fill).shadow(color: Color(hex: 0x3D6596).opacity(0.18), radius: 14, y: 7) }
            .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(Color.white.opacity(0.95), lineWidth: 1))
    }
}

extension View {
    func card(_ padding: CGFloat = 18) -> some View { modifier(Card(padding: padding)) }
    /// A list or form on the page background.
    func wavePage() -> some View { scrollContentBackground(.hidden).background(PageBackground()) }

    /// A search field that always stays above the list. The system's own field sits at the bottom of the screen, or hides until the list is pulled down.
    func searchBox(_ text: Binding<String>, _ prompt: String) -> some View {
        safeAreaInset(edge: .top, spacing: 0) { SearchBox(text: text, prompt: prompt) }
    }
}

/// Deep navy with a fine gold edge below. Other colors (green for bridge movement) have no gold edge.
struct NavyPlate: View {
    var radius: CGFloat = 17
    private let gold = LinearGradient(colors: [Color(hex: 0xF0A818), Color(hex: 0xFFD25A), Color(hex: 0xF0A818)], startPoint: .leading, endPoint: .trailing)
    private let navy = LinearGradient(colors: [Color(hex: 0x0B3468), Color(hex: 0x031F48)], startPoint: .top, endPoint: .bottom)
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: radius, style: .continuous).fill(gold).offset(y: 3)
            RoundedRectangle(cornerRadius: radius, style: .continuous).fill(navy)
        }
        .shadow(color: Color.navy.opacity(0.22), radius: 7, y: 5)
    }
}

struct FilledButton: ButtonStyle {
    var colors: [Color] = []
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .foregroundColor(.white)
            .multilineTextAlignment(.center)
            .padding(.horizontal, 16)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background {
                if colors.isEmpty, !enabled { RoundedRectangle(cornerRadius: 17, style: .continuous).fill(Color(hex: 0x2A4C7D)) }
                else if colors.isEmpty { NavyPlate() }
                else { RoundedRectangle(cornerRadius: 14, style: .continuous).fill(LinearGradient(colors: colors, startPoint: .topLeading, endPoint: .bottomTrailing)) }
            }
            .opacity(enabled ? (configuration.isPressed ? 0.8 : 1) : 0.45)
    }
}

struct OutlineButton: ButtonStyle {
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.subheadline.weight(.semibold))
            .foregroundColor(.navy)
            .padding(.horizontal, 16)
            .frame(minHeight: 46)
            .background(Color.white, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Color(hex: 0xB9CDE6), lineWidth: 1))
            .contentShape(Rectangle())
            .opacity(enabled ? (configuration.isPressed ? 0.7 : 1) : 0.45)
    }
}

struct InputBox: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(.horizontal, 14)
            .frame(minHeight: 50)
            .background(Color.white.opacity(0.9), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Color(hex: 0xB9CDE6), lineWidth: 1))
    }
}

struct SearchBox: View {
    @Binding var text: String
    var prompt: String
    /// Opens the keyboard at once, for a field that a search button shows.
    var focused = false
    @FocusState private var typing: Bool

    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: "magnifyingglass").foregroundColor(.muted).accessibilityHidden(true)
            TextField(prompt, text: $text).focused($typing).submitLabel(.search).autocorrectionDisabled().textInputAutocapitalization(.never)
            if !text.isEmpty {
                Button { text = "" } label: { Image(systemName: "xmark.circle.fill").foregroundColor(.muted).frame(width: 32, height: 44) }.buttonStyle(.plain).accessibilityLabel("Clear search")
            }
        }
        .modifier(InputBox())
        .contentShape(Rectangle())
        .onTapGesture { typing = true }
        .onAppear { if focused { typing = true } }
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
        // Not into the safe area: the color would cover the page title above.
        .background(Color(hex: 0xEAF2FD).opacity(0.94), ignoresSafeAreaEdges: [])
    }
}

struct Notice: View {
    var text: String
    var error = false
    var body: some View {
        if !text.isEmpty {
            Text(text).font(.subheadline).foregroundColor(error ? .bad : .muted).frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

struct LoadProblem: View {
    var text: String
    var retry: () -> Void
    var body: some View {
        VStack(spacing: 14) {
            Text(text).multilineTextAlignment(.center).foregroundColor(.navy)
            Button("Try again", action: retry).buttonStyle(OutlineButton())
        }
        .frame(maxWidth: .infinity)
        .card()
    }
}

/// The website's own pictures: from the app when bundled, otherwise from has-station.com.
struct SiteImage: View {
    var name: String
    var folder = "/assets/pbb/"
    var mode = ContentMode.fit
    private static let cache = NSCache<NSString, UIImage>()

    static func bundled(_ name: String) -> UIImage? {
        if let image = cache.object(forKey: name as NSString) { return image }
        guard let file = Bundle.main.url(forResource: name, withExtension: nil, subdirectory: "Site"),
              let image = UIImage(contentsOfFile: file.path) else { return nil }
        cache.setObject(image, forKey: name as NSString)
        return image
    }

    var body: some View {
        if let image = Self.bundled(name) {
            Image(uiImage: image).resizable().aspectRatio(contentMode: mode)
        } else {
            AsyncImage(url: URL(string: API.origin + folder + name)) { image in
                image.resizable().aspectRatio(contentMode: mode)
            } placeholder: { Color(hex: 0xE4EDF8).frame(minHeight: 160) }
        }
    }
}

struct Avatar: View {
    var profile: Profile?
    var size: CGFloat
    var override: UIImage?

    private var picture: UIImage? {
        if let override { return override }
        guard let text = profile?.avatar, text.hasPrefix("data:"), let comma = text.firstIndex(of: ",") else { return nil }
        return Data(base64Encoded: String(text[text.index(after: comma)...])).flatMap { UIImage(data: $0) }
    }

    var body: some View {
        ZStack {
            Circle().fill(Color(hex: 0xDCEBFC))
            if let picture { Image(uiImage: picture).resizable().scaledToFill() }
            else { Text(profile?.initials ?? "").font(.system(size: size * 0.36, weight: .bold)).foregroundColor(Color(hex: 0x2B62A0)) }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
        .overlay(Circle().stroke(Color.white, lineWidth: 2))
        .accessibilityHidden(true)
    }
}

enum Photo {
    /// A JPEG data URL no longer than `limit` characters, at most `side` points on its long edge.
    static func dataURL(_ image: UIImage, side: CGFloat, limit: Int) -> String? {
        var longest = side
        for quality in [0.78, 0.6, 0.45] {
            let ratio = min(1, longest / max(image.size.width, image.size.height, 1))
            let size = CGSize(width: max(1, image.size.width * ratio), height: max(1, image.size.height * ratio))
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            format.opaque = true
            let small = UIGraphicsImageRenderer(size: size, format: format).image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
            if let data = small.jpegData(compressionQuality: quality) {
                let text = "data:image/jpeg;base64," + data.base64EncodedString()
                if text.count <= limit { return text }
            }
            longest *= 0.8
        }
        return nil
    }
}

struct Camera: UIViewControllerRepresentable {
    var done: (UIImage?) -> Void
    static var available: Bool { UIImagePickerController.isSourceTypeAvailable(.camera) }

    func makeCoordinator() -> Coordinator { Coordinator(done: done) }
    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = context.coordinator
        return picker
    }
    func updateUIViewController(_ controller: UIImagePickerController, context: Context) {}

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let done: (UIImage?) -> Void
        init(done: @escaping (UIImage?) -> Void) { self.done = done }
        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            done(info[.originalImage] as? UIImage)
        }
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { done(nil) }
    }
}

/// Reports every touch in the window without taking it away from buttons or scrolling.
struct TouchWatcher: UIViewRepresentable {
    var touched: () -> Void

    final class Recognizer: UIGestureRecognizer {
        var touched: () -> Void = {}
        override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
            touched()
            state = .failed
        }
    }
    final class Host: UIView {
        let recognizer = Recognizer()
        override func didMoveToWindow() {
            super.didMoveToWindow()
            recognizer.view?.removeGestureRecognizer(recognizer)
            recognizer.cancelsTouchesInView = false
            recognizer.delaysTouchesEnded = false
            window?.addGestureRecognizer(recognizer)
        }
    }
    func makeUIView(context: Context) -> Host {
        let view = Host()
        view.isUserInteractionEnabled = false
        return view
    }
    func updateUIView(_ view: Host, context: Context) { view.recognizer.touched = touched }
}
