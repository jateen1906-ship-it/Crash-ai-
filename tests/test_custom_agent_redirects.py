"""Security tests for redirect handling and response limits in CustomHTTPAgent."""

import httpx
import pytest

from agents import custom_http_agent
from agents.custom_http_agent import CustomHTTPAgent

BASE_CONFIG = {
    "name": "Redirect Test",
    "endpoint": "https://api.public-example.com/chat",
    "request_template": {"message": "{{ATTACK}}"},
    "response_path": "response",
}


def _agent(handler) -> CustomHTTPAgent:
    client = httpx.Client(transport=httpx.MockTransport(handler), follow_redirects=False)
    # allow_private_urls=False so redirect targets are SSRF-validated like in production.
    return CustomHTTPAgent(config=BASE_CONFIG, allow_private_urls=False, client=client)


def test_redirect_to_cloud_metadata_is_blocked():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(302, headers={"location": "https://169.254.169.254/latest/meta-data/"})

    with pytest.raises(RuntimeError, match="blocked by security policy"):
        _agent(handler).respond("hello")


def test_redirect_to_plain_http_is_blocked():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(301, headers={"location": "http://api.public-example.com/chat"})

    with pytest.raises(RuntimeError, match="non-HTTPS"):
        _agent(handler).respond("hello")


def test_307_redirect_preserves_post_body():
    seen: list[tuple[str, str, bytes]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append((request.method, str(request.url), request.content))
        if request.url.path == "/chat":
            return httpx.Response(307, headers={"location": "/v2/chat"})
        return httpx.Response(200, json={"response": "ok from v2"})

    assert _agent(handler).respond("payload") == "ok from v2"
    assert seen[1][0] == "POST"
    assert seen[1][1] == "https://api.public-example.com/v2/chat"
    assert b"payload" in seen[1][2]


def test_too_many_redirects():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(307, headers={"location": "/loop"})

    with pytest.raises(RuntimeError, match="maximum allowed redirects"):
        _agent(handler).respond("hello")


def test_oversized_response_is_rejected(monkeypatch):
    monkeypatch.setattr(custom_http_agent, "CUSTOM_AGENT_MAX_RESPONSE_BYTES", 1024)

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=b'{"response": "' + b"a" * 5000 + b'"}')

    with pytest.raises(ValueError, match="byte limit"):
        _agent(handler).respond("hello")
