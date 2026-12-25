import SwiftUI

/// Tells people on an older version that a new one is out. The website keeps the newest versions in
/// `app-version.json`: "store" for the App Store and "testflight" for testers. Without that file nothing shows.
@MainActor
final class UpdateNotice: ObservableObject {
    static let shared = UpdateNotice()
    @Published private(set) var link: URL?
    private var checked: Date?

    private static var fromTestFlight: Bool { Bundle.main.appStoreReceiptURL?.lastPathComponent == "sandboxReceipt" }

    /// On opening the app, and again when it comes back after an hour.
    func check() async {
        #if DEBUG
        if Demo.screen != nil { if Demo.step == "update" { link = URL(string: "https://apps.apple.com") }; return }
        #endif
        if let checked, Date().timeIntervalSince(checked) < 3600 { return }
        checked = Date()
        guard let newest = try? await API.shared.load("/app-version.json", signedIn: false) else { checked = nil; return }
        let mine = Int(Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "") ?? 0
        let offer = Self.fromTestFlight ? newest.testflight : newest.store
        guard mine > 0, offer.build.int > mine else { link = nil; return }
        link = Self.fromTestFlight ? URL(string: "itms-beta://") : URL(string: offer.url.text).flatMap { $0.scheme == "https" && $0.host == "apps.apple.com" ? $0 : nil }
    }

    func later() { link = nil }
}

/// The words of the notice in the language of the iPhone; English for any other.
struct UpdateWords {
    var title: String, text: String, update: String, later: String

    static func forLanguages(_ languages: [String]) -> UpdateWords {
        let code = (languages.first ?? "en").lowercased()
        if code.hasPrefix("zh") {
            let traditional = ["hant", "-tw", "-hk", "-mo"].contains { code.contains($0) }
            return traditional
                ? UpdateWords(title: "有新版本", text: "HAS-Station 已推出新版本，請更新後繼續使用。", update: "立即更新", later: "稍後")
                : UpdateWords(title: "有新版本", text: "HAS-Station 已发布新版本，请更新后继续使用。", update: "立即更新", later: "稍后")
        }
        switch code.prefix(while: { $0 != "-" && $0 != "_" }) {
        case "es": return UpdateWords(title: "Nueva versión disponible", text: "Hay una nueva versión de HAS-Station. Actualiza la app para seguir usándola.", update: "Actualizar", later: "Más tarde")
        case "ko": return UpdateWords(title: "새 버전이 있습니다", text: "HAS-Station의 새 버전이 출시되었습니다. 업데이트한 후 계속 사용해 주세요.", update: "업데이트", later: "나중에")
        case "ja": return UpdateWords(title: "新しいバージョンがあります", text: "HAS-Stationの新しいバージョンが公開されました。アップデートしてご利用ください。", update: "アップデート", later: "後で")
        case "vi": return UpdateWords(title: "Đã có phiên bản mới", text: "HAS-Station đã có phiên bản mới. Vui lòng cập nhật để tiếp tục sử dụng.", update: "Cập nhật", later: "Để sau")
        case "fil", "tl": return UpdateWords(title: "May bagong bersyon", text: "May bagong bersyon ang HAS-Station. Mag-update para magpatuloy sa paggamit.", update: "I-update", later: "Mamaya")
        case "fr": return UpdateWords(title: "Nouvelle version disponible", text: "Une nouvelle version de HAS-Station est disponible. Mettez l’app à jour pour continuer.", update: "Mettre à jour", later: "Plus tard")
        default: return UpdateWords(title: "New version available", text: "A new version of HAS-Station is out. Please update to keep using the app.", update: "Update now", later: "Later")
        }
    }
}

struct UpdateCard: View {
    @ObservedObject private var notice = UpdateNotice.shared
    @Environment(\.openURL) private var openURL
    private let words = UpdateWords.forLanguages(Locale.preferredLanguages)

    var body: some View {
        if let link = notice.link {
            ZStack {
                Color.black.opacity(0.35).ignoresSafeArea()
                VStack(spacing: 14) {
                    Image(systemName: "arrow.down.app.fill").font(.system(size: 44)).foregroundColor(.navy).accessibilityHidden(true)
                    Text(words.title).font(.title3.bold()).foregroundColor(.navy)
                    Text(words.text).font(.subheadline).foregroundColor(.navy)
                    Button(words.update) { openURL(link); notice.later() }.buttonStyle(FilledButton())
                    Button(words.later) { notice.later() }.font(.headline).foregroundColor(.navy).frame(minHeight: 44)
                }
                .multilineTextAlignment(.center)
                .padding(22)
                .background(Color.white, in: RoundedRectangle(cornerRadius: 24))
                .padding(.horizontal, 32)
                .accessibilityAddTraits(.isModal)
            }
        }
    }
}
