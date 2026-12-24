# MBNFit bridge

A program for a Windows PC of the gym, for ZKTeco terminals that cannot reach MBNFit over HTTPS. See `main.go`.
The page "devices" offers `public/mbnfit-bridge.exe`. After a change, build it again:

    GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o ../../public/mbnfit-bridge.exe .

Optional files next to the program:

- `mbnfit-bridge.txt`: one terminal per line, `address [comm key]`, for a terminal with a comm key or on another network.
- `mbnfit-bridge.json`: written by the program, the last entry sent per terminal.

Tried against an independent simulator (samananias/zkteco-simulator-app, both read modes) and our own simulated terminal (TCP and UDP, the three record layouts, comm key), on Linux and with the Windows file under Wine; and with the Windows file on Windows 10 (simulated terminals, TCP and UDP), not yet on real hardware. Wine 9 refuses a UDP option of Go (error 10045), so UDP terminals are not found there: not a fault of the program.
