class ElevationUnavailable(Exception):
    """No trustworthy elevation for a requested location.

    Raised instead of returning a placeholder height (such as 0 m), because a
    made-up terrain value produces a plausible but wrong RF result.
    server.py maps it to HTTP 422.
    """
