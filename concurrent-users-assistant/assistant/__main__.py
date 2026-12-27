"""Starts the service: python -m assistant"""

import os

import uvicorn

if __name__ == "__main__":
    # Only this computer can reach it, unless HOST says otherwise.
    host, port = os.environ.get("HOST", "127.0.0.1"), int(os.environ.get("PORT", "5000"))
    uvicorn.run("assistant.app:create_app_from_env", factory=True, host=host, port=port)
