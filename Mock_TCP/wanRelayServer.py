# Gemini and Copilot generated


import json
import socket
import threading

HOST = "0.0.0.0"
NODE_PORT = 8084    # ESP32 connects outbound here
CLIENT_PORT = 8083  # React Native app connects outbound here

lock = threading.Lock()
node_conn = None
node_ip = None
connected_nodes = []
client_conns = set()
latest_payload = None


def parse_node_registration(line: str, addr):
    try:
        payload = json.loads(line)
    except json.JSONDecodeError:
        return None

    if not isinstance(payload, dict):
        return None

    fields = {str(key).lower(): value for key, value in payload.items()}
    name = fields.get("name")
    lan_ip = fields.get("lanip", fields.get("lan_ip"))
    lan_port = fields.get("lanport", fields.get("lan_port"))
    ip = fields.get("ip") or addr[0]

    if not isinstance(name, str) or not name.strip():
        return None
    if not isinstance(lan_ip, str) or not lan_ip.strip():
        return None
    if isinstance(lan_port, bool) or not isinstance(lan_port, int):
        return None
    if not 1 <= lan_port <= 65535:
        return None

    return {
        "name": name.strip(),
        "ip": ip if isinstance(ip, str) else addr[0],
        "lan_ip": lan_ip.strip(),
        "lan_port": lan_port,
    }


def remove_node_connection(conn):
    global node_conn, node_ip
    with lock:
        connected_nodes[:] = [
            node for node in connected_nodes if node["connection"] is not conn
        ]
        if node_conn is conn:
            node_conn = connected_nodes[-1]["connection"] if connected_nodes else None
        if not connected_nodes:
            node_ip = None
        elif node_ip not in [node["ip"] for node in connected_nodes]:
            node_ip = connected_nodes[-1]["ip"]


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


def send_node_list(conn):
    with lock:
        nodes = [
            {
                "type": "node",
                "name": node["name"],
                "ip": node["ip"],
                "lan_ip": node["lan_ip"],
                "lan_port": node["lan_port"],
            }
            for node in sorted(connected_nodes, key=lambda item: item["name"])
        ]
        packets = [json.dumps(node, separators=(",", ":")) for node in nodes]
        packets.append(
            json.dumps(
                {"type": "node_list_complete", "count": len(nodes)},
                separators=(",", ":"),
            )
        )
        conn.sendall(("\n".join(packets) + "\n").encode("utf-8"))


def handle_node(conn, addr):
    global node_conn, node_ip, latest_payload
    print(f"[+] ESP32 node connected: {addr}")
    with lock:
        node_conn = conn
        node_ip = addr[0]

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
                registration = parse_node_registration(line, addr)
                if registration:
                    registration["connection"] = conn
                    replaced_connections = []
                    with lock:
                        remaining_nodes = []
                        for node in connected_nodes:
                            if node["name"] == registration["name"]:
                                replaced_connections.append(node["connection"])
                            else:
                                remaining_nodes.append(node)
                        connected_nodes[:] = remaining_nodes
                        connected_nodes.append(registration)
                        node_conn = conn
                        node_ip = registration["ip"]
                    for old_conn in replaced_connections:
                        if old_conn is not conn:
                            old_conn.close()
                    print(
                        "[NODE] Registered {name} ({ip}; LAN {lan_ip}:{lan_port})".format(
                            **registration
                        )
                    )
                    continue
                with lock:
                    latest_payload = line
                broadcast_to_clients(line)
    finally:
        remove_node_connection(conn)
        conn.close()
        print(f"[-] ESP32 node disconnected: {addr}")


def handle_client(conn, addr):
    print(f"[+] Client connected: {addr}")

    with lock:
        snap = latest_payload
        sensor_ip = node_ip
        client_conns.add(conn)

    if sensor_ip:
        try:
            announcement = json.dumps(
                {"type": "sensor_server_ip", "ip": sensor_ip}
            )
            conn.sendall((announcement + "\n").encode("utf-8"))
        except OSError:
            pass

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
                if line == "requestList":
                    send_node_list(conn)
                    continue
                # Validate JSON before forwarding control commands
                try:
                    command = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if isinstance(command, dict) and command.get("cmd") == "requestList":
                    send_node_list(conn)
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