/*
  Home Electronics Lab - ESP32 firmware v1.0
  REST API for the "Home Electronics Lab" PWA.

  Board : any ESP32 dev board (Arduino-ESP32 core 2.x or 3.x)
  Needs : no extra libraries (WiFi, WebServer, ESPmDNS, Preferences are built in)

  API (JSON)
    GET  /api/info             -> {name, version, outputs, authRequired}      (public)
    POST /api/auth   {pin}     -> {token}                                      (public, rate limited)
    GET  /api/outputs          -> {outputs:[{id,state}]}                       (Bearer token)
    POST /api/outputs/{id} {state:"on"|"off"} -> {id,state}                    (Bearer token)
    PUT  /api/pin {oldPin,newPin} -> {ok:true}                                 (revokes all tokens)

  SAFETY: relay modules can switch MAINS voltage. Only wire low-voltage loads
  (LEDs, 5V devices) while learning, or have a qualified person do mains wiring.
*/
#include <WiFi.h>
#include <WebServer.h>
#include <ESPmDNS.h>
#include <Preferences.h>

// ======== EDIT THESE ========
const char* WIFI_SSID = "YOUR_WIFI_NAME";
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";
const char* HOSTNAME  = "labdevice";        // reachable as http://labdevice.local

const uint8_t OUTPUT_PINS[] = {23, 22};     // GPIO 23 = your LED. 22 = placeholder for 2nd output/relay
const bool ACTIVE_LOW = false;              // set true for most relay modules (they switch ON when pin is LOW)
const char* DEFAULT_PIN = "YOUR_DEFAULT_PIN";           // change it from the app after first login
// ============================

const uint8_t NUM_OUTPUTS = sizeof(OUTPUT_PINS) / sizeof(OUTPUT_PINS[0]);
const char* FW_VERSION = "1.0.0";
const int MAX_TOKENS = 4;
const int MAX_FAILS = 5;
const unsigned long LOCK_MS = 30000;

WebServer server(80);
Preferences prefs;
String pinCode;
String tokens[MAX_TOKENS];
uint8_t nextToken = 0;
bool outState[sizeof(OUTPUT_PINS)];
int failCount = 0;
unsigned long lockedUntil = 0;

// ---------- helpers ----------
void writeOutput(uint8_t i, bool on) {
  outState[i] = on;
  digitalWrite(OUTPUT_PINS[i], (on != ACTIVE_LOW) ? HIGH : LOW);
}

void cors() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  server.sendHeader("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS");
  server.sendHeader("Access-Control-Allow-Private-Network", "true");
}

void sendJson(int code, const String& body) {
  cors();
  server.send(code, "application/json", body);
}

void sendError(int code, const char* msg) {
  sendJson(code, String("{\"error\":\"") + msg + "\"}");
}

// Tiny JSON string-value extractor: finds "key":"value"
String jsonString(const String& body, const char* key) {
  String k = String("\"") + key + "\"";
  int i = body.indexOf(k);
  if (i < 0) return "";
  i = body.indexOf(':', i + k.length());
  if (i < 0) return "";
  i = body.indexOf('"', i);
  if (i < 0) return "";
  int j = body.indexOf('"', i + 1);
  if (j < 0) return "";
  return body.substring(i + 1, j);
}

bool authed() {
  if (!server.hasHeader("Authorization")) return false;
  String h = server.header("Authorization");
  if (!h.startsWith("Bearer ")) return false;
  String t = h.substring(7);
  if (t.length() == 0) return false;
  for (int i = 0; i < MAX_TOKENS; i++) if (tokens[i] == t) return true;
  return false;
}

bool requireAuth() {
  if (authed()) return true;
  sendError(401, "unauthorized");
  return false;
}

String newToken() {
  char buf[17];
  snprintf(buf, sizeof(buf), "%08x%08x", (unsigned)esp_random(), (unsigned)esp_random());
  return String(buf);
}

// ---------- handlers ----------
void handleInfo() {
  String s = String("{\"name\":\"") + HOSTNAME + "\",\"version\":\"" + FW_VERSION +
             "\",\"outputs\":" + NUM_OUTPUTS + ",\"authRequired\":true}";
  sendJson(200, s);
}

void handleAuth() {
  if (millis() < lockedUntil) {
    sendJson(429, String("{\"error\":\"locked\",\"retryInSec\":") + ((lockedUntil - millis()) / 1000 + 1) + "}");
    return;
  }
  String pin = jsonString(server.arg("plain"), "pin");
  if (pin.length() > 0 && pin == pinCode) {
    failCount = 0;
    String t = newToken();
    tokens[nextToken] = t;
    nextToken = (nextToken + 1) % MAX_TOKENS;
    sendJson(200, String("{\"token\":\"") + t + "\"}");
    return;
  }
  if (++failCount >= MAX_FAILS) { lockedUntil = millis() + LOCK_MS; failCount = 0; }
  sendError(401, "bad pin");
}

void handleOutputsGet() {
  if (!requireAuth()) return;
  String s = "{\"outputs\":[";
  for (uint8_t i = 0; i < NUM_OUTPUTS; i++) {
    if (i) s += ",";
    s += String("{\"id\":") + i + ",\"state\":" + (outState[i] ? "true" : "false") + "}";
  }
  s += "]}";
  sendJson(200, s);
}

void handleOutputSet() {
  if (!requireAuth()) return;
  String uri = server.uri();                       // /api/outputs/<id>
  int id = uri.substring(uri.lastIndexOf('/') + 1).toInt();
  if (id < 0 || id >= NUM_OUTPUTS) { sendError(404, "no such output"); return; }
  String st = jsonString(server.arg("plain"), "state");
  if (st != "on" && st != "off") { sendError(400, "state must be on|off"); return; }
  writeOutput(id, st == "on");
  sendJson(200, String("{\"id\":") + id + ",\"state\":" + (outState[id] ? "true" : "false") + "}");
}

void handlePin() {
  String body = server.arg("plain");
  String oldPin = jsonString(body, "oldPin");
  String newPin = jsonString(body, "newPin");
  if (oldPin != pinCode) { sendError(401, "bad pin"); return; }
  if (newPin.length() < 4 || newPin.length() > 8) { sendError(400, "PIN must be 4-8 digits"); return; }
  for (size_t i = 0; i < newPin.length(); i++) if (!isDigit(newPin[i])) { sendError(400, "PIN must be 4-8 digits"); return; }
  pinCode = newPin;
  prefs.putString("pin", pinCode);
  for (int i = 0; i < MAX_TOKENS; i++) tokens[i] = "";
  sendJson(200, "{\"ok\":true}");
}

void handleNotFound() {
  if (server.method() == HTTP_OPTIONS) { cors(); server.send(204); return; }   // CORS preflight
  String uri = server.uri();
  if (uri.startsWith("/api/outputs/") && server.method() == HTTP_POST) { handleOutputSet(); return; }
  sendError(404, "not found");
}

// ---------- setup / loop ----------
void setup() {
  Serial.begin(115200);
  for (uint8_t i = 0; i < NUM_OUTPUTS; i++) {   // safe default: everything OFF at boot
    pinMode(OUTPUT_PINS[i], OUTPUT);
    writeOutput(i, false);
  }

  prefs.begin("lab", false);
  pinCode = prefs.getString("pin", DEFAULT_PIN);

  WiFi.mode(WIFI_STA);
  WiFi.setHostname(HOSTNAME);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("Connecting to Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) { delay(400); Serial.print("."); }
  Serial.println();
  Serial.print("IP address: "); Serial.println(WiFi.localIP());

  if (MDNS.begin(HOSTNAME)) Serial.printf("Open the app and connect to: %s.local\n", HOSTNAME);

  const char* keep[] = {"Authorization"};
  server.collectHeaders(keep, 1);
  server.on("/api/info", HTTP_GET, handleInfo);
  server.on("/api/auth", HTTP_POST, handleAuth);
  server.on("/api/outputs", HTTP_GET, handleOutputsGet);
  server.on("/api/pin", HTTP_PUT, handlePin);
  server.onNotFound(handleNotFound);
  server.begin();
}

void loop() {
  server.handleClient();
  if (WiFi.status() != WL_CONNECTED) {          // auto-reconnect
    WiFi.reconnect();
    delay(2000);
  }
}
