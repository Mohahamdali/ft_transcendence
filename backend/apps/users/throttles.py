from rest_framework.throttling import AnonRateThrottle


class LoginThrottle(AnonRateThrottle):
    scope = "login"


class TwoFactorThrottle(AnonRateThrottle):
    scope = "two_factor"


class PasswordResetThrottle(AnonRateThrottle):
    scope = "password_reset"

class EmailVerificationThrottle(AnonRateThrottle):
    scope = "email_verification"
