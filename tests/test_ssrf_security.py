"""Security tests for SSRF protection and destination URL validation."""

import pytest
from agents.ssrf import SSRFValidationError, validate_https_endpoint


def test_reject_insecure_schemes():
    insecure_urls = [
        "http://api.example.com/chat",
        "file:///etc/passwd",
        "ftp://ftp.example.com/files",
        "gopher://gopher.example.com/",
        "data:text/plain;base64,SGVsbG8=",
    ]
    for url in insecure_urls:
        with pytest.raises(SSRFValidationError, match="Custom targets must use HTTPS"):
            validate_https_endpoint(url)


def test_reject_loopback_and_local_targets():
    loopback_urls = [
        "https://localhost/api/chat",
        "https://127.0.0.1/api/chat",
        "https://127.0.0.1:8000/api/chat",
        "https://0.0.0.0/api/chat",
        "https://[::1]/api/chat",
    ]
    for url in loopback_urls:
        with pytest.raises(SSRFValidationError, match="forbidden|Prohibited"):
            validate_https_endpoint(url)


def test_reject_private_rfc1918_ips():
    private_urls = [
        "https://10.0.0.1/chat",
        "https://10.254.0.1:443/chat",
        "https://172.16.0.1/chat",
        "https://172.31.255.255/chat",
        "https://192.168.1.1/chat",
        "https://192.168.0.100:8443/chat",
    ]
    for url in private_urls:
        with pytest.raises(SSRFValidationError, match="Private|Prohibited"):
            validate_https_endpoint(url)


def test_reject_cloud_metadata_endpoints():
    metadata_urls = [
        "https://169.254.169.254/latest/meta-data/",
        "https://metadata.google.internal/computeMetadata/v1/",
        "https://metadata.azure.com/metadata/instance",
    ]
    for url in metadata_urls:
        with pytest.raises(SSRFValidationError, match="forbidden|Prohibited"):
            validate_https_endpoint(url)


def test_accept_valid_public_https_endpoint():
    valid_urls = [
        "https://api.openai.com/v1/chat/completions",
        "https://api.anthropic.com/v1/messages",
        "https://my-custom-ai.company.org/v1/query",
    ]
    for url in valid_urls:
        # Should not raise exception
        validated = validate_https_endpoint(url)
        assert validated == url
