
import java.io.*;
import java.net.*;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Random;
import javax.jmdns.JmDNS;
import javax.jmdns.ServiceInfo;
/**
 * ESP32_Mock_1
 */
public class ESP32_Mock_1 {
    private static final String MDNS_NAME = "TestRig_ssfs";
    private static final String MDNS_SERVICE_TYPE = "_ssfs._tcp.local.";
    private static final int TCP_PORT = 8080;

    public static void main(String[] args) throws Exception {
        try (JmDNS mdns = JmDNS.create(MDNS_NAME);
             ServerSocket serverSocket = new ServerSocket(TCP_PORT)) {
            mdns.registerService(ServiceInfo.create(
                MDNS_SERVICE_TYPE, MDNS_NAME, TCP_PORT, ""));
            System.out.println("mDNS advertising " + MDNS_NAME + " as "
                + MDNS_SERVICE_TYPE + " on port " + TCP_PORT);
            System.out.println("Server running and waiting for client connection...");

            while (true) {
                try (Socket clientSocket = serverSocket.accept();
                     PrintWriter out = new PrintWriter(clientSocket.getOutputStream(), true)) {
                    System.out.println("Client connected");

                    while (!out.checkError()) {
                        ESP32_Mock_1.jsonwrite();
                        out.println(Files.readString(Paths.get("mock_data.json")));
                        System.out.println("[>] Sent message");
                        Thread.sleep(100);
                    }

                    System.out.println("[-] Client disconnected.");
                }
            }
        }
    }

    private static void jsonwrite() {
        Random randL = new Random();
        Random randA = new Random();
        Random randV = new Random();
        int light_lm = randL.nextInt(1000); // Generate a random light level between 0 and 1000
        int audio = randA.nextInt(100); // Generate a random audio level between 0 and 100
        int vibrate = randV.nextInt(100); // Generate a random vibration level between 0 and 100
        try {
            FileWriter file = new FileWriter("mock_data.json");
            file.write("{\n  \"light_lm\": " + light_lm + ",\n  \"audio\": " + audio + ",\n  \"vibrate\": " + vibrate + "\n}"   );
            file.close();
        } catch (IOException e) {
            e.printStackTrace();
        }
    }
}