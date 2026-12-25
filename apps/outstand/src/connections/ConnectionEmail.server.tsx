import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Preview,
  Row,
  Section,
  Text,
  render,
  toPlainText
} from "react-email"
import { logos } from "../compose/channelLogos"
import { accountType, invitationSubject, type ConnectionRequest } from "./request"

const muted = "#666666"
const border = "1px solid #e5e5e5"
const accent = "#0b7965"
const copy = { fontSize: "13px", lineHeight: "20px", margin: "0 0 20px" }
const fine = { fontSize: "12px", lineHeight: "18px", margin: "0", color: muted }

type EmailProps = { request: ConnectionRequest; link: string; reminder: boolean; timeZone: string }

function ConnectionEmail({ request, link, reminder, timeZone }: EmailProps) {
  const { workspaceName, organizationName, sender, message, expiresAt, rows } = request
  const origin = new URL(link).origin
  const by = sender && sender !== organizationName ? sender + " at " + organizationName : organizationName
  const outstanding = rows.filter((row) => !row.connected)
  const account = rows.length === 1 ? "account" : "accounts"
  const list = new Intl.ListFormat("en").format(outstanding.map((row) => row.platform))

  const expires =
    expiresAt &&
    new Date(expiresAt).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
      timeZone
    })

  return (
    <Html lang="en">
      <Head>
        <style>
          {
            "@media only screen and (max-width: 520px) { .invitation > tbody > tr > td { padding: 24px 18px !important; } }"
          }
        </style>
      </Head>
      <Preview>{(list || "Your accounts") + " requested by " + by}</Preview>
      <Body style={{ margin: 0, backgroundColor: "#fafafa", fontFamily: "Geist, Arial, sans-serif", color: "#0a0a0a" }}>
        <Container style={{ maxWidth: "600px", width: "100%", margin: "0 auto", overflowWrap: "anywhere" }}>
          <Section
            className="invitation"
            style={{ padding: "32px 40px", backgroundColor: "#ffffff", border, borderRadius: "12px" }}
          >
            <Row style={{ marginBottom: "20px" }}>
              <Column width="42">
                <div
                  style={{
                    backgroundColor: "#155e75",
                    color: "#fff",
                    fontWeight: 600,
                    textAlign: "center",
                    borderRadius: "8px",
                    fontFamily: "Georgia, serif",
                    width: "32px",
                    lineHeight: "32px"
                  }}
                >
                  {Array.from(workspaceName)[0]?.toUpperCase()}
                </div>
              </Column>
              <Column style={{ fontWeight: 600, fontSize: "15px" }}>{workspaceName}</Column>
            </Row>
            <Heading
              as="h1"
              style={{
                fontSize: "22px",
                lineHeight: "29px",
                letterSpacing: "-0.4px",
                margin: "0 0 20px",
                fontWeight: 600
              }}
            >
              {reminder ? "Finish connecting " : "Connect "}
              {workspaceName}’s social {account}
            </Heading>
            <Text style={{ ...copy, color: muted }}>
              {sender ? by + " asked you to connect " : "Please connect "}
              {list || "your accounts"} so {organizationName === workspaceName ? "your team" : organizationName} can
              schedule and publish posts
              {organizationName === workspaceName ? "" : " for " + workspaceName}.
            </Text>
            {message && (
              <Text
                style={{ ...copy, padding: "4px 0 4px 14px", borderLeft: "3px solid #e5e5e5", whiteSpace: "pre-wrap" }}
              >
                {message}
              </Text>
            )}
            {rows.map(({ platform, connected }) => {
              const icon = logos.get(platform) ?? platform.toLowerCase()

              return (
                <Row key={platform} style={{ borderBottom: border }}>
                  <Column width="44" style={{ padding: "10px 0" }}>
                    <div
                      style={{
                        border,
                        borderRadius: "8px",
                        width: "30px",
                        lineHeight: "30px",
                        fontSize: "13px",
                        textAlign: "center"
                      }}
                    >
                      <Img
                        width="16"
                        height="16"
                        style={{ margin: "7px auto" }}
                        alt=""
                        src={origin + "/email/" + icon + ".png"}
                      />
                    </div>
                  </Column>
                  <Column style={{ fontSize: "13px", lineHeight: "18px", fontWeight: 500 }}>
                    {platform}
                    <div style={{ ...fine, fontWeight: 400 }}>{connected ? "Connected" : accountType(platform)}</div>
                  </Column>
                </Row>
              )
            })}
            <Section style={{ padding: "20px 0" }}>
              <Button
                href={link}
                rel="noreferrer"
                style={{
                  backgroundColor: accent,
                  color: "#fff",
                  padding: "12px 24px",
                  borderRadius: "8px",
                  fontWeight: 600,
                  fontSize: "14px",
                  lineHeight: "20px"
                }}
              >
                {reminder ? "Finish connecting" : "Connect accounts"}
              </Button>
            </Section>
            <Section
              style={{ backgroundColor: "#fafafa", borderRadius: "10px", padding: "14px", marginBottom: "20px" }}
            >
              <Row>
                <Column width="26" style={{ verticalAlign: "top" }}>
                  <Img src={origin + "/email/shield.png"} alt="" width="16" height="16" />
                </Column>
                <Column style={fine}>
                  Sign in on each platform’s own page. Your passwords stay with you. You can remove access at any time.
                </Column>
              </Row>
            </Section>
            <Text style={fine}>
              {expires ? "This link expires " + expires + "." : "Links expire after seven days."} If you weren’t
              expecting this email, you can ignore it.
            </Text>
          </Section>
          <Text style={{ ...fine, textAlign: "center", marginTop: "16px" }}>
            Sent by Outstand on behalf of {organizationName}
          </Text>
        </Container>
      </Body>
    </Html>
  )
}

export async function renderInvitation(props: EmailProps) {
  const { request, reminder } = props

  const subject = (
    reminder
      ? "Reminder to connect " + request.workspaceName + "’s accounts"
      : invitationSubject(request.workspaceName, request.organizationName)
  ).replace(/[\r\n]+/g, " ")

  const html = await render(<ConnectionEmail {...props} />)

  return { subject, html, text: toPlainText(html) }
}
