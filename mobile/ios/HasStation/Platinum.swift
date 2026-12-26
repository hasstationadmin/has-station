import SwiftUI

/// The A1 Platinum Crystal glass of LAKE's design kit, drawn natively: the same gradients, edges and shadows as its SVG files.
struct Crystal: View {
    enum Look { case neutral, selected, done, progress, idle, section, segment, track }
    var look: Look
    var radius: CGFloat

    private struct Tone { var top: UInt32; var bottom: UInt32; var rim: UInt32; var shade: UInt32; var depth: Double; var line: CGFloat = 1.35 }
    private var tone: Tone {
        switch look {
        case .neutral: return Tone(top: 0xFBFDFF, bottom: 0xE6EDF5, rim: 0xD6E1ED, shade: 0x6F89A8, depth: 0.2)
        case .selected: return Tone(top: 0xF5FEFF, bottom: 0xD5F3F8, rim: 0x27BCD1, shade: 0x4C9AAA, depth: 0.2, line: 1.8)
        case .done: return Tone(top: 0xF3FEF9, bottom: 0xC8EEE0, rim: 0x53BA99, shade: 0x588F80, depth: 0.24, line: 1.6)
        case .progress: return Tone(top: 0xFFFCF4, bottom: 0xFBE9C4, rim: 0xF0A31A, shade: 0xA08450, depth: 0.22, line: 1.6)
        case .idle: return Tone(top: 0xFDFFFF, bottom: 0xE8F0F8, rim: 0xD6E1ED, shade: 0x6889AA, depth: 0.22)
        case .section: return Tone(top: 0xF6FAFF, bottom: 0xE5EFF8, rim: 0xE6EFF9, shade: 0x7896B7, depth: 0.18)
        case .segment: return Tone(top: 0xFFFFFF, bottom: 0xEAF3FE, rim: 0xBCD3ED, shade: 0x6F97C0, depth: 0.23)
        case .track: return Tone(top: 0xDCE6F1, bottom: 0xC7D6E7, rim: 0xD4E1EE, shade: 0x95ABC3, depth: 0.08)
        }
    }

    var body: some View {
        let tone = self.tone
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        let fill = LinearGradient(stops: [.init(color: Color(hex: tone.top).opacity(0.96), location: 0), .init(color: Color(hex: tone.top).opacity(0.73), location: 0.53), .init(color: Color(hex: tone.bottom).opacity(0.88), location: 1)], startPoint: .top, endPoint: .bottom)
        let rim = LinearGradient(stops: [.init(color: .white, location: 0), .init(color: Color(hex: tone.rim).opacity(0.86), location: 0.45), .init(color: Color(hex: tone.rim).opacity(0.95), location: 1)], startPoint: .topLeading, endPoint: .bottomTrailing)
        ZStack {
            shape.fill(Color(hex: tone.shade).opacity(tone.depth)).offset(y: 4).blur(radius: 3)
            shape.fill(fill)
            shape.fill(EllipticalGradient(colors: [.white.opacity(0.76), .white.opacity(0)], center: UnitPoint(x: 0.22, y: 0), startRadiusFraction: 0, endRadiusFraction: 0.85))
            shape.inset(by: 2).stroke(Color.white.opacity(0.72), lineWidth: 0.7)
            shape.strokeBorder(rim, lineWidth: tone.line)
        }
        .accessibilityHidden(true)
    }
}

/// A light curve across the lower right of a glass plate, in the coordinates of the design file.
private struct Ribbon: Shape {
    var box: CGSize
    var from: CGPoint
    var bend: CGPoint
    var pull: CGPoint
    var to: CGPoint
    var closed = false

    func path(in rect: CGRect) -> Path {
        func place(_ point: CGPoint) -> CGPoint { CGPoint(x: rect.minX + point.x / box.width * rect.width, y: rect.minY + point.y / box.height * rect.height) }
        var path = Path()
        path.move(to: place(from))
        path.addCurve(to: place(to), control1: place(bend), control2: place(pull))
        if closed {
            path.addLine(to: place(CGPoint(x: to.x, y: box.height)))
            path.addLine(to: place(CGPoint(x: from.x, y: box.height)))
            path.closeSubpath()
        }
        return path
    }
}

/// The outer plate of Confirm Gate.
struct GatePlate: View {
    private let box = CGSize(width: 360, height: 208)
    private let fill = LinearGradient(stops: [.init(color: Color(hex: 0xF9FCFF).opacity(0.94), location: 0), .init(color: Color(hex: 0xE9F2FC).opacity(0.84), location: 0.37), .init(color: Color(hex: 0xD7E6F6).opacity(0.76), location: 0.75), .init(color: Color(hex: 0xE7F3FF).opacity(0.94), location: 1)], startPoint: .topLeading, endPoint: .bottomTrailing)
    private let outer = LinearGradient(stops: [.init(color: .white, location: 0), .init(color: Color(hex: 0xD9E8F7), location: 0.18), .init(color: Color(hex: 0x7396BF).opacity(0.8), location: 0.49), .init(color: Color(hex: 0xEEF6FE), location: 0.78), .init(color: .white, location: 1)], startPoint: .topLeading, endPoint: .bottomTrailing)
    private let inner = LinearGradient(colors: [.white.opacity(0.98), Color(hex: 0xF4FAFF).opacity(0.8), Color(hex: 0xB0C9E6).opacity(0.85)], startPoint: .topLeading, endPoint: .bottomTrailing)
    private let ribbon = LinearGradient(colors: [.white.opacity(0.1), .white.opacity(0.45), Color(hex: 0x8BABD2).opacity(0.5)], startPoint: .topLeading, endPoint: .bottomTrailing)
    private let edge = LinearGradient(colors: [.white.opacity(0), .white.opacity(0.87), .white.opacity(0.98)], startPoint: .leading, endPoint: .trailing)

    private var wide: Ribbon { Ribbon(box: box, from: CGPoint(x: 120, y: 199), bend: CGPoint(x: 215, y: 195), pull: CGPoint(x: 290, y: 169), to: CGPoint(x: 360, y: 110)) }
    private var narrow: Ribbon { Ribbon(box: box, from: CGPoint(x: 214, y: 199), bend: CGPoint(x: 279, y: 188), pull: CGPoint(x: 326, y: 162), to: CGPoint(x: 360, y: 138)) }
    private func filled(_ curve: Ribbon) -> Ribbon { var copy = curve; copy.closed = true; return copy }

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 25, style: .continuous)
        ZStack {
            shape.fill(Color(hex: 0x4E7097).opacity(0.24)).offset(y: 6).blur(radius: 5)
            shape.fill(fill)
            shape.fill(EllipticalGradient(colors: [.white.opacity(0.9), .white.opacity(0)], center: UnitPoint(x: 0.22, y: 0), startRadiusFraction: 0, endRadiusFraction: 0.95))
            ZStack {
                filled(wide).fill(ribbon)
                wide.stroke(edge, lineWidth: 2)
                filled(narrow).fill(Color(hex: 0xACC9E8).opacity(0.34))
                narrow.stroke(Color.white.opacity(0.95), lineWidth: 1.3)
            }
            .clipShape(shape)
            shape.inset(by: 6).stroke(inner, lineWidth: 1.3)
            shape.inset(by: 3.5).stroke(Color.white, lineWidth: 1.8)
            shape.strokeBorder(outer, lineWidth: 3)
        }
        .accessibilityHidden(true)
    }
}

/// The lens behind the gate number.
struct GateLens: View {
    private let fill = LinearGradient(stops: [.init(color: Color(hex: 0xFCFEFF).opacity(0.91), location: 0), .init(color: Color(hex: 0xE3EFFC).opacity(0.67), location: 0.44), .init(color: Color(hex: 0xC0D5ED).opacity(0.68), location: 1)], startPoint: .topLeading, endPoint: .bottomTrailing)
    private let rim = LinearGradient(colors: [.white, .white.opacity(0.9), Color(hex: 0xA2BCD8).opacity(0.82)], startPoint: .topLeading, endPoint: .bottomTrailing)
    private let facet = LinearGradient(colors: [.white.opacity(0.03), Color(hex: 0xFDFEFF).opacity(0.79)], startPoint: .topLeading, endPoint: .bottomTrailing)
    private var curve: Ribbon { Ribbon(box: CGSize(width: 160, height: 82), from: CGPoint(x: 42, y: 82), bend: CGPoint(x: 91, y: 78), pull: CGPoint(x: 126, y: 58), to: CGPoint(x: 160, y: 23)) }

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 17, style: .continuous)
        var facetShape = curve
        facetShape.closed = true
        return ZStack {
            shape.fill(Color(hex: 0x6685AB).opacity(0.23)).offset(y: 4).blur(radius: 3.3)
            shape.fill(fill)
            ZStack { facetShape.fill(facet); curve.stroke(Color.white.opacity(0.94), lineWidth: 1.2) }.clipShape(shape)
            shape.inset(by: 3).stroke(Color.white.opacity(0.9), lineWidth: 1)
            shape.strokeBorder(rim, lineWidth: 2)
        }
        .accessibilityHidden(true)
    }
}
