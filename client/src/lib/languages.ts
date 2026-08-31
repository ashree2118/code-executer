import type { Language } from "@/lib/types";

export const LANGUAGES: Array<{ value: Language; label: string }> = [
  { value: "python", label: "Python" },
  { value: "javascript", label: "JavaScript" },
  { value: "java", label: "Java" },
];

export const DEFAULT_CODE: Record<Language, string> = {
  python: `def main():
    name = input() or "World"
    print(f"Hello, {name}!")

if __name__ == "__main__":
    main()
`,
  javascript: `const readline = require("readline");

const rl = readline.createInterface({ input: process.stdin });
let input = "";

rl.on("line", (line) => {
  input = line;
});

rl.on("close", () => {
  const name = input.trim() || "World";
  console.log(\`Hello, \${name}!\`);
});
`,
  java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in);
        String name = scanner.hasNextLine() ? scanner.nextLine().trim() : "";
        if (name.isEmpty()) {
            name = "World";
        }
        System.out.println("Hello, " + name + "!");
    }
}
`,
};
