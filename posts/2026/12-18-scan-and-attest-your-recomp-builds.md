---
title: "scan and attest your recomp builds"
date: 2026-12-18
tags: [recomp, security, supply chain, github actions]
summary: "ai assisted ports and static recomps ship huge generated c and prebuilt binaries. a short workflow to scan them with yara-x and sign provenance."
unlisted: true
---

2026 is the year of the ai assisted port and the static recomp. a console binary goes in, a few hundred thousand lines of generated c or c++ come out, and a build script turns it into something you run on your desktop.

## why it hides risk

- nobody reads 500k lines of generated c. review does not scale to it.
- a recomp repo often ships a prebuilt binary, a lifted data blob or a vendored toolchain beside the source.
- a pull request that touches a generated file looks like noise. a payload fits in that noise.
- a downloaded build gives you no proof of which commit and which runner made it.

you cannot audit the output by eye. you can scan it and you can prove where it came from.

## the workflow

this scans the repo and the build output with yara-x and the yara-forge core ruleset. it writes `SHA256SUMS` and signs build provenance with github artifact attestations. it needs no api secrets. the built in `GITHUB_TOKEN` is enough.

```yaml
name: scan-and-attest
on:
  push:
    tags: ["v*"]
  workflow_dispatch:

permissions:
  contents: read

jobs:
  build:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      id-token: write
      attestations: write
    steps:
      - uses: actions/checkout@v4

      - name: build
        run: |
          cmake -B out -DCMAKE_BUILD_TYPE=Release
          cmake --build out -j"$(nproc)"

      - name: install yara-x
        env:
          GH_TOKEN: ${{ github.token }}
        run: |
          mkdir -p "$RUNNER_TEMP/yrx"
          gh release download -R VirusTotal/yara-x \
            -p '*x86_64-unknown-linux-gnu.tar.gz' -D "$RUNNER_TEMP/yrx"
          tar -xzf "$RUNNER_TEMP"/yrx/*.tar.gz -C "$RUNNER_TEMP/yrx"
          echo "$RUNNER_TEMP/yrx" >> "$GITHUB_PATH"

      - name: fetch yara-forge core rules
        env:
          GH_TOKEN: ${{ github.token }}
        run: |
          mkdir -p "$RUNNER_TEMP/rules"
          gh release download -R YARAHQ/yara-forge \
            -p 'yara-forge-rules-core.zip' -D "$RUNNER_TEMP/rules"
          unzip -q "$RUNNER_TEMP"/rules/yara-forge-rules-core.zip -d "$RUNNER_TEMP/rules"

      - name: scan
        run: |
          rules="$(find "$RUNNER_TEMP/rules" -name '*.yar' | head -n 1)"
          yr scan -r "$rules" . out > "$RUNNER_TEMP/hits.txt"
          cat "$RUNNER_TEMP/hits.txt"
          test ! -s "$RUNNER_TEMP/hits.txt"

      - name: checksums
        run: |
          cd out
          find . -type f \( -name '*.exe' -o -name '*.so' -o -name '*.bin' \) \
            -print0 | sort -z | xargs -0 sha256sum > ../SHA256SUMS

      - name: attest provenance
        uses: actions/attest-build-provenance@v2
        with:
          subject-checksums: SHA256SUMS

      - uses: actions/upload-artifact@v4
        with:
          name: build
          path: |
            out
            SHA256SUMS
```

## what the job proves

- any rule hit fails the job before anything is signed.
- the checksum file lists every shipped binary by hash.
- the attestation ties those hashes to this repo, this commit and this runner.
- a user checks a download with `gh attestation verify <file> --repo <owner>/<repo>`.

## limits

yara rules catch known bad patterns. they do not prove clean code. an attestation proves where a build came from, not that the source is safe. together they shrink the blind spot. they do not remove it.
