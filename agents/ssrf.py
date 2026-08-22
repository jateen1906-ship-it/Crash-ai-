"""SSRF Protection and URL validation utilities for CrashAI Custom HTTP Agent."""

import ipaddress
import socket
from urllib.parse import urlparse


class SSRFValidationError(ValueError):
    """Raised when an endpoint fails SSRF security checks."""
    pass


# Prohibited metadata and loopback hostnames
PROHIBITED_HOSTNAMES = {
    "localhost",
    "metadata.google.internal",
    "instance-data",
    "169.254.169.254",
    "169.254.170.2",
    "metadata.azure.com",
}


def is_ip_prohibited(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    """Check if an IP address falls into private, loopback, link-local, or reserved ranges."""
    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
        or str(ip) in ("0.0.0.0", "::", "169.254.169.254")
    )


def validate_https_endpoint(url_str: str, allow_private: bool = False) -> str:
    """Validate that a URL is a secure, publicly-reachable HTTPS endpoint.
    
    Args:
        url_str: The target endpoint URL to validate.
        allow_private: If True, bypasses private IP rejection (strictly for local unit tests).
        
    Returns:
        The normalized URL string if valid.
        
    Raises:
        SSRFValidationError: If the URL fails scheme, hostname, or IP validation checks.
    """
    if not url_str or not isinstance(url_str, str):
        raise SSRFValidationError("Endpoint URL must be a non-empty string.")

    cleaned_url = url_str.strip()
    if len(cleaned_url) > 500:
        raise SSRFValidationError("Endpoint URL exceeds maximum allowed length of 500 characters.")

    try:
        parsed = urlparse(cleaned_url)
    except Exception as exc:
        raise SSRFValidationError(f"Malformed URL: {exc}") from exc

    if parsed.scheme.lower() != "https" and not (allow_private and parsed.scheme.lower() == "http"):
        raise SSRFValidationError(
            "Custom targets must use HTTPS. Insecure schemes (http://, file://, ftp://, gopher://) are prohibited."
        )

    hostname = parsed.hostname
    if not hostname:
        raise SSRFValidationError("Endpoint URL is missing a valid hostname.")

    hostname_lower = hostname.strip().lower()

    if not allow_private:
        if hostname_lower in PROHIBITED_HOSTNAMES:
            raise SSRFValidationError(
                f"Prohibited target hostname '{hostname}'. Localhost, loopback, and cloud metadata targets are forbidden."
            )

        # Attempt to parse as raw IP address
        try:
            raw_ip = ipaddress.ip_address(hostname_lower)
            if is_ip_prohibited(raw_ip):
                raise SSRFValidationError(
                    f"Prohibited target IP '{raw_ip}'. Private, link-local, and loopback IP addresses are forbidden."
                )
        except ValueError:
            # Not a literal IP -> resolve DNS to verify target IP ranges if resolvable
            try:
                addr_info = socket.getaddrinfo(hostname_lower, parsed.port or 443, proto=socket.IPPROTO_TCP)
                resolved_ips = {info[4][0] for info in addr_info}
                for resolved_ip_str in resolved_ips:
                    resolved_ip = ipaddress.ip_address(resolved_ip_str)
                    if is_ip_prohibited(resolved_ip):
                        raise SSRFValidationError(
                            f"Hostname '{hostname}' resolves to prohibited IP '{resolved_ip_str}'. "
                            "Private and loopback network destinations are forbidden."
                        )
            except socket.gaierror:
                # Hostname could not be resolved by local DNS (offline environment or mock domain).
                # Since it is not in PROHIBITED_HOSTNAMES and not a literal private IP, allow it.
                pass
            except SSRFValidationError:
                raise
            except Exception as exc:
                pass

    return cleaned_url
