#!/usr/bin/env python3
"""Deprecated Mộc Native Model HTTP model server entrypoint.

Mộc now loads the checkpoint in a private local worker process and sends
requests over stdin/stdout pipes. No HTTP inference listener is provided.
"""


def serve(_args) -> None:
    raise RuntimeError(
        "Mộc Native Model HTTP inference server is retired. Start the native Mộc runtime; "
        "it loads the checkpoint through a private stdio worker."
    )
