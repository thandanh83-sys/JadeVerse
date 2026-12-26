"""Loopback-only HTTP bridge between the browser and Python Mộc runtimes."""
from __future__ import annotations

import ipaddress
import json
import secrets
from http.server import BaseHTTPRequestHandler, HTTPServer
from typing import Any, Iterable
from urllib.parse import urlsplit
from .input_contract import InputContractError, validate_input_contract
from .runtime_lifecycle import RuntimeLifecycle, RuntimeState

MAX_REQUEST_BYTES = 16 * 1024
MAX_QUERY_CODEPOINTS = 5000


class LocalMocHTTPServer(HTTPServer):
    def __init__(self, address: tuple[str, int], agent: Any, allowed_origins: Iterable[str]):
        self.agent = agent
        self.allowed_origins = frozenset(
            origin.strip().rstrip("/") for origin in allowed_origins
            if isinstance(origin, str) and origin.strip()
        )
        self.session_token = secrets.token_urlsafe(32)
        self.lifecycle = RuntimeLifecycle()
        self.lifecycle.transition(RuntimeState.STARTING, "listener_initializing")
        try:
            super().__init__(address, LocalMocRequestHandler)
        except Exception:
            self.lifecycle.transition(RuntimeState.FAILED, "listener_bind_failed")
            raise
        self.lifecycle.transition(RuntimeState.READY, "listener_bound")

    def shutdown(self) -> None:
        if self.lifecycle.state in {RuntimeState.READY, RuntimeState.DEGRADED}:
            self.lifecycle.transition(RuntimeState.STOPPING, "shutdown_requested")
        super().shutdown()

    def server_close(self) -> None:
        state = self.lifecycle.state
        if state in {RuntimeState.READY, RuntimeState.DEGRADED, RuntimeState.FAILED}:
            self.lifecycle.transition(RuntimeState.STOPPING, "listener_closing")
        super().server_close()
        if self.lifecycle.state == RuntimeState.STOPPING:
            self.lifecycle.transition(RuntimeState.STOPPED, "listener_closed")


class LocalMocRequestHandler(BaseHTTPRequestHandler):
    server: LocalMocHTTPServer
    protocol_version = "HTTP/1.1"
    server_version = "MocLocal/1"
    sys_version = ""

    def log_message(self, format: str, *args: Any) -> None:
        # Do not log prompts, IP details, source metadata or tokens.
        return

    def _origin(self) -> str:
        return self.headers.get("Origin", "").strip().rstrip("/")

    def _allowed_origin(self) -> bool:
        return bool(self._origin()) and self._origin() in self.server.allowed_origins

    def _json(self, status: int, payload: dict[str, Any], *, cors: bool = False) -> None:
        body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store, max-age=0")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        if cors:
            self.send_header("Access-Control-Allow-Origin", self._origin())
            self.send_header("Vary", "Origin")
        self.end_headers()
        self.wfile.write(body)

    def _error(self, status: int, code: str) -> None:
        self._json(status, {"error": code}, cors=self._allowed_origin())

    def do_OPTIONS(self) -> None:
        if not self._allowed_origin():
            self._error(403, "MOC_ORIGIN_DENIED")
            return
        method = self.headers.get("Access-Control-Request-Method", "").upper()
        if method and method not in {"GET", "POST"}:
            self._error(405, "MOC_METHOD_NOT_ALLOWED")
            return
        self.send_response(204)
        self.send_header("Content-Length", "0")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", self._origin())
        self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
        self.send_header("Access-Control-Max-Age", "300")
        if self.headers.get("Access-Control-Request-Private-Network", "").lower() == "true":
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.end_headers()

    def do_GET(self) -> None:
        route = urlsplit(self.path).path
        if route not in {"/v1/session", "/v1/health"}:
            self._error(404, "MOC_ROUTE_NOT_FOUND")
            return
        if not self._allowed_origin():
            self._error(403, "MOC_ORIGIN_DENIED")
            return
        if route == "/v1/session":
            self._json(200, {
                "version": "moc.local-session.v1",
                "token": self.server.session_token,
            }, cors=True)
        else:
            self._json(200, self.server.lifecycle.public_health(), cors=True)

    def do_POST(self) -> None:
        if urlsplit(self.path).path != "/v1/ask":
            self._error(404, "MOC_ROUTE_NOT_FOUND")
            return
        if not self._allowed_origin():
            self._error(403, "MOC_ORIGIN_DENIED")
            return
        expected = "Bearer " + self.server.session_token
        if not secrets.compare_digest(self.headers.get("Authorization", ""), expected):
            self._error(401, "MOC_SESSION_REQUIRED")
            return
        if self.headers.get("Content-Type", "").split(";", 1)[0].strip().lower() != "application/json":
            self._error(415, "MOC_JSON_REQUIRED")
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self._error(400, "MOC_INVALID_CONTENT_LENGTH")
            return
        if size < 1 or size > MAX_REQUEST_BYTES:
            self._error(413, "MOC_REQUEST_TOO_LARGE")
            return
        try:
            payload = json.loads(self.rfile.read(size).decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            self._error(400, "MOC_INVALID_JSON")
            return
        if not isinstance(payload, dict) or set(payload) != {"input_contract"}:
            self._error(400, "MOC_INVALID_REQUEST_SHAPE")
            return
        try:
            input_contract = validate_input_contract(payload.get("input_contract"))
        except InputContractError:
            self._error(400, "MOC_INPUT_CONTRACT_INVALID")
            return
        query = input_contract["original_query"]
        if len(query) > MAX_QUERY_CODEPOINTS:
            self._error(413, "MOC_INPUT_TOO_LONG")
            return
        try:
            result = self.server.agent.ask(query, input_contract=input_contract).to_public_dict()
        except ValueError as exc:
            code = "MOC_INPUT_TOO_LONG" if "MOC_INPUT_TOO_LONG" in str(exc) else "MOC_QUERY_REJECTED"
            self._error(413 if code == "MOC_INPUT_TOO_LONG" else 400, code)
            return
        except Exception:
            self._error(500, "MOC_AGENT_ERROR")
            return
        self._json(200, {"version": "moc.local-response.v1", "result": result}, cors=True)


def create_local_server(
    agent: Any, *, host: str = "127.0.0.1", port: int = 8765,
    allowed_origins: Iterable[str] = (),
) -> LocalMocHTTPServer:
    try:
        address = ipaddress.ip_address(host)
    except ValueError as exc:
        raise ValueError("MOC_SERVER_LOOPBACK_ONLY") from exc
    if not address.is_loopback or address.version != 4 or str(address) != "127.0.0.1":
        raise ValueError("MOC_SERVER_LOOPBACK_ONLY")
    if not 0 <= int(port) <= 65535:
        raise ValueError("MOC_SERVER_INVALID_PORT")
    origins = tuple(
        value.strip().rstrip("/") for value in allowed_origins
        if isinstance(value, str) and value.strip()
    )
    if not origins:
        raise ValueError("MOC_SERVER_ORIGIN_REQUIRED")
    for origin in origins:
        parsed = urlsplit(origin)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc or parsed.path not in {"", "/"}:
            raise ValueError("MOC_SERVER_INVALID_ORIGIN")
        if parsed.username or parsed.password or parsed.query or parsed.fragment:
            raise ValueError("MOC_SERVER_INVALID_ORIGIN")
    return LocalMocHTTPServer((host, int(port)), agent, origins)


def serve_local_agent(
    agent: Any, *, host: str = "127.0.0.1", port: int = 8765,
    allowed_origins: Iterable[str] = (),
) -> None:
    server = create_local_server(agent, host=host, port=port, allowed_origins=allowed_origins)
    print(f"Mộc local bridge listening on http://{host}:{server.server_port}")
    print("Only the configured browser origins can obtain a session token.")
    try:
        server.serve_forever(poll_interval=0.25)
    except KeyboardInterrupt:
        print("\nMộc local bridge stopped.")
    finally:
        server.server_close()
