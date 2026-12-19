#!/usr/bin/env python3
"""Approve the app's sign-in on a konstruktor test hub, as a person would.

The app asks lok for a device code and opens the configure page in a browser;
on the emulator nobody looks at that page (and there may be no browser at all).
This takes the newest pending app code from lok itself, logs into lok as the
hub's user and accepts the code through lok's management API. The app's own
token poll then goes through. A port of orkestrator-next's
`e2e/fixtures/lok.ts` (`approveDeviceCode`), standard library only.

    hub-approve.py <hub-dir> [--since <unix-seconds>] [--timeout <seconds>]

<hub-dir> is the folder `konstruktor hub create` made: its
`secrets/access.json` names the gateway, the hub and the user.
"""

import argparse
import http.cookiejar
import json
import subprocess
import sys
import time
import urllib.parse
import urllib.request

# Run inside the lok container: the newest app code not yet bound to anyone.
NEWEST_CODE = """
from fakts.models import DeviceCode
code = DeviceCode.objects.filter(kind="app", created_at__gte=__import__("datetime").datetime.fromtimestamp({since}, __import__("datetime").timezone.utc)).order_by("-created_at").first()
print("CODE=" + (code.code if code else ""))
"""


def newest_code(hub_dir: str, since: float) -> str | None:
    shell = NEWEST_CODE.format(since=since)
    out = subprocess.run(
        ["docker", "compose", "exec", "-T", "lok", "python", "manage.py", "shell", "-c", shell],
        cwd=hub_dir,
        capture_output=True,
        text=True,
    )
    for line in out.stdout.splitlines():
        if line.startswith("CODE=") and line[5:]:
            return line[5:]
    if out.returncode != 0:
        print(out.stderr[-2000:], file=sys.stderr)
    return None


class Lok:
    def __init__(self, base: str):
        self.base = base.rstrip("/")
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def cookie(self, name: str) -> str:
        return next((c.value for c in self.jar if c.name == name), "")

    def login(self, username: str, password: str) -> None:
        page = f"{self.base}/lok/accounts/login/"
        self.opener.open(page).read()
        form = urllib.parse.urlencode(
            {"csrfmiddlewaretoken": self.cookie("csrftoken"), "login": username, "password": password}
        ).encode()
        request = urllib.request.Request(page, data=form, headers={"Referer": page})
        try:
            self.opener.open(request).read()
        except urllib.error.HTTPError as error:  # a redirect it will not follow is fine
            if error.code >= 400:
                raise
        if not self.cookie("sessionid"):
            raise SystemExit(f"{username} could not log into lok at {self.base}")

    def graphql(self, query: str, variables: dict) -> dict:
        request = urllib.request.Request(
            f"{self.base}/lok/managementgraphql/",
            data=json.dumps({"query": query, "variables": variables}).encode(),
            headers={
                "Content-Type": "application/json",
                "X-CSRFToken": self.cookie("csrftoken"),
                "Referer": f"{self.base}/",
            },
        )
        body = json.loads(self.opener.open(request).read())
        if body.get("errors") or not body.get("data"):
            raise SystemExit(f"{query}: {json.dumps(body)}")
        return body["data"]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("hub_dir")
    parser.add_argument("--since", type=float, default=0, help="only codes made after this unix time")
    parser.add_argument("--timeout", type=float, default=180)
    args = parser.parse_args()

    with open(f"{args.hub_dir}/secrets/access.json") as handle:
        access = json.load(handle)
    user = access["users"][0]

    deadline = time.time() + args.timeout
    code = None
    while time.time() < deadline and not code:
        code = newest_code(args.hub_dir, args.since)
        if not code:
            time.sleep(3)
    if not code:
        raise SystemExit("the app asked lok for no device code")
    print(f"approving device code {code}")

    lok = Lok(access["gateway_url"])
    lok.login(user["username"], user["password"])
    pending = lok.graphql("query($c: String!) { deviceCodeByCode(deviceCode: $c) { id } }", {"c": code})
    hubs = lok.graphql("{ hubs { id name } }", {})["hubs"]
    hub = next((h for h in hubs if h["name"] == access["hub"]), None)
    if not hub:
        raise SystemExit(f"lok has no hub {access['hub']}: {hubs}")
    lok.graphql(
        "mutation($i: AcceptDeviceCodeInput!) { acceptDeviceCode(input: $i) { id } }",
        {
            "i": {
                "deviceCode": pending["deviceCodeByCode"]["id"],
                "code": code,
                "hub": hub["id"],
                "allowIonscale": False,
            }
        },
    )
    print("approved")


if __name__ == "__main__":
    main()
