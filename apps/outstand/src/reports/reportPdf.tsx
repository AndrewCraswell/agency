import { Document, Page, Text, View, Font, pdf } from "@react-pdf/renderer"
import type { ClientCopy } from "../domain/clientCopy"

let registered = false

const green = "#006b57"
const ink = "#182522"
const secondary = "#526861"
const border = "1 solid #dce4df"
const heading = { fontSize: 15, fontWeight: 700, marginTop: 16, marginBottom: 6 } as const

export function reportPdf(copy: ClientCopy, fonts = { regular: "/fonts/Inter-400.ttf", bold: "/fonts/Inter-700.ttf" }) {
  if (!registered) {
    Font.register({ family: "Inter", fonts: [{ src: fonts.regular }, { src: fonts.bold, fontWeight: 700 }] })
    registered = true
  }

  return pdf(
    <Document title={copy.workspaceName + " / " + copy.period} author={copy.organizationName}>
      <Page
        size="A4"
        style={{
          fontFamily: "Inter",
          fontSize: 10,
          color: ink,
          paddingHorizontal: 42,
          paddingTop: 72,
          paddingBottom: 56,
          lineHeight: 1.5
        }}
      >
        <View
          fixed
          style={{
            position: "absolute",
            top: 26,
            left: 42,
            right: 42,
            flexDirection: "row",
            justifyContent: "space-between",
            borderBottom: "3 solid " + (copy.accent ?? green),
            paddingBottom: 10
          }}
        >
          <Text style={{ fontWeight: 700, maxLines: 1, width: "76%", color: ink }}>{copy.workspaceName}</Text>
          <Text>{copy.period}</Text>
        </View>
        <View
          fixed
          style={{
            position: "absolute",
            bottom: 24,
            height: 20,
            left: 42,
            right: 42,
            flexDirection: "row",
            justifyContent: "space-between",
            color: secondary,
            fontSize: 9
          }}
        >
          <Text style={{ maxLines: 1, width: "75%" }}>{copy.organizationName}</Text>
        </View>
        <Text
          fixed
          style={{
            position: "absolute",
            right: 42,
            bottom: 30,
            width: 90,
            textAlign: "right",
            color: secondary,
            fontSize: 9
          }}
          render={({ pageNumber, totalPages }) => [pageNumber, totalPages].join(" of ")}
        />
        <Text
          minPresenceAhead={60}
          style={{ fontSize: copy.editorial ? 30 : 24, lineHeight: 1.3, fontWeight: 700, marginBottom: 10 }}
        >
          {copy.title}
        </Text>
        {!copy.metrics.length && (
          <Text style={{ color: secondary, marginBottom: 8 }}>No measurements for {copy.period}.</Text>
        )}
        {copy.body && (
          <Text orphans={3} widows={3}>
            {copy.body}
          </Text>
        )}
        {copy.metrics.length > 0 && (
          <View
            wrap={false}
            style={{
              marginTop: 16,
              padding: 14,
              backgroundColor: copy.editorial ? "#f4f0eb" : "#e9f4ef",
              borderRadius: 8,
              flexDirection: "row"
            }}
          >
            {copy.metrics.map((item) => (
              <View key={item.label} style={{ flexGrow: 1, flexBasis: 0 }}>
                <Text style={{ color: secondary, fontSize: 9 }}>{item.label}</Text>
                <Text
                  style={{ color: green, fontWeight: 700, fontSize: item.value.length > 10 ? 12 : 16, marginBottom: 4 }}
                >
                  {item.value}
                </Text>
                {item.detail && <Text style={{ fontSize: 8 }}>{item.detail}</Text>}
              </View>
            ))}
          </View>
        )}
        {copy.groups.map((g) => (
          <View key={g.title}>
            <Text minPresenceAhead={42} style={heading}>
              {g.title}
            </Text>
            {g.rows.map((r, i) => (
              <View
                key={i}
                wrap={r.value.length + r.label.length > 600}
                style={{ borderTop: border, paddingVertical: 7, flexDirection: "row", justifyContent: "space-between" }}
              >
                <Text style={{ width: "40%" }}>{r.label}</Text>
                <View style={{ width: "58%", textAlign: "right" }}>
                  <Text>{r.value}</Text>
                  {r.detail && <Text style={{ fontSize: 9, color: secondary }}>{r.detail}</Text>}
                </View>
              </View>
            ))}
          </View>
        ))}
        {copy.next && (
          <View wrap={copy.next.length > 500}>
            <Text style={heading} minPresenceAhead={48}>
              Next steps
            </Text>
            <Text orphans={2} widows={2}>
              {copy.next}
            </Text>
          </View>
        )}
      </Page>
    </Document>
  ).toBlob()
}
