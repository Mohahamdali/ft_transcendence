import hashlib

from rest_framework.throttling import AnonRateThrottle, SimpleRateThrottle


class LoginThrottle(AnonRateThrottle):
    scope = "login"


class TwoFactorThrottle(AnonRateThrottle):
    scope = "two_factor"


class PasswordResetThrottle(AnonRateThrottle):
    scope = "password_reset"

class EmailVerificationThrottle(AnonRateThrottle):
    scope = "email_verification"


class EmailAddressThrottle(SimpleRateThrottle):
    UNITS = {"s": 1, "m": 60, "h": 3600, "d": 86400}

    def parse_rate(self, rate):
        if rate is None:
            return (None, None)
        num, period = rate.split("/")
        return (int(num), int(period[:-1] or 1) * self.UNITS[period[-1]])

    def get_cache_key(self, request, view):
        data = request.data if isinstance(request.data, dict) else {}
        email = str(data.get("email", "")).strip().lower()
        if not email:
            return None
        ident = hashlib.sha256(email.encode()).hexdigest()
        return self.cache_format % {"scope": self.scope, "ident": ident}


class PasswordResetEmailThrottle(EmailAddressThrottle):
    scope = "password_reset_email"


class EmailVerificationEmailThrottle(EmailAddressThrottle):
    scope = "email_verification_email"
