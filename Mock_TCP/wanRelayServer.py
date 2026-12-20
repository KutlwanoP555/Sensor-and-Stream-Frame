# Gemini generated


import json
import socket
import threading
import time

HOST = "0.0.0.0"
NODE_PORT = 8084    # ESP32 connects outbound here
CLIENT_PORT = 8083  # React Native app connects outbound here

lock = threading.Lock()
node_conn = None
client_conns = set()
latest_payload = None


def broadcast_to_clients(line: str):
    msg = (line + "\n").encode("utf-8")
    with lock:
        dead = []
        for c in client_conns:
            try:
                c.sendall(msg)
            except OSError:
                dead.append(c)
        for c in dead:
            client_conns.discard(c)


def handle_node(conn, addr):
    global node_conn, latest_payload
    print(f"[+] ESP32 node connected: {addr}")
    with lock:
        node_conn = conn

    buf = ""
    try:
        while True:
            data = conn.recv(1024)
            if not data:
                break
            buf += data.decode("utf-8", errors="ignore")
            while "\n" in buf:
                line, buf = buf.split("\n", 1)
                line = line.strip()
                if not line:
                    continue
                with lock:
                    latest_payload = line
                broadcast_to_clients(line)
    finally:
        with lock:
            if node_conn is conn:
                node_conn = None
        conn.close()
        print(f"[-] ESP32 node disconnected: {addr}")


def handle_client(conn, addr):
    print(f"[+] Client connected: {addr}")
    with lock:
        snap = latest_payload
        client_conns.add(conn)

    # Send cached latest reading immediately so UI isn't blank
    if snap:
        try:
            conn.sendall((snap + "\n").encode("utf-8"))
        except OSError:
            pass

    buf = ""
    try:
        while True:
            data = conn.recv(1024)
            if not data:
                break
            buf += data.decode("utf-8", errors="ignore")
            while "\n" in buf:
                line, buf = buf.split("\n", 1)
                line = line.strip()
                if not line:
                    continue
                # Validate JSON before forwarding control commands
                try:
                    json.loads(line)
                except json.JSONDecodeError:
                    continue
                with lock:
                    target = node_conn
                if target:
                    try:
                        target.sendall((line + "\n").encode("utf-8"))
                    except OSError:
                        pass
    finally:
        with lock:
            client_conns.discard(conn)
        conn.close()
        print(f"[-] Client disconnected: {addr}")


def accept_loop(port, handler):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as srv:
        srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        srv.bind((HOST, port))
        srv.listen()
        print(f"[*] Listening on {HOST}:{port}")
        while True:
            conn, addr = srv.accept()
            threading.Thread(target=handler, args=(conn, addr), daemon=True).start()


if __name__ == "__main__":
    threading.Thread(target=accept_loop, args=(NODE_PORT, handle_node), daemon=True).start()
    accept_loop(CLIENT_PORT, handle_client)