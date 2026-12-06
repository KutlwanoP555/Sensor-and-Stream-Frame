
import java.io.*;
import java.net.*;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Random;
/**
 * ESP32_Mock_1
 */
public class ESP32_Mock_1 {
    public static void main(String[] args) throws Exception {
    
    //creating a server socket with port 8080
    ServerSocket serverSocket = new ServerSocket(8080);
    System.out.println("Server running and waiting for client connection...");

    // accepting incoming connection
    Socket clientSocket = serverSocket.accept();
    System.out.println("Client connected");

    // Setup input and output streams for communication with the client
    PrintWriter out = new PrintWriter(clientSocket.getOutputStream(),true);
    
    while(!out.checkError()){
        ESP32_Mock_1.jsonwrite();
        out.println(Files.readString(Paths.get("mock_data.json")));
        System.out.println("[>] Sent message");
        Thread.sleep(100);
    }

    System.out.println("[-] Client disconnected.");
        clientSocket.close();
        serverSocket.close();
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