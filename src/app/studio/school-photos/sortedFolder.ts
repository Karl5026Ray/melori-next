// Reads the "Sorted-…" folder saved by the Melori Picture Day tool:
//   Sorted-School-…/Grade-3-Ms.-Lee/Stone_Ava/Stone_Ava_01.jpg + Image-Log.csv
// The log has real names; without it we fall back to the folder names.

export interface StudentFolder {
  folder: string;
  student: string;
  grade: string;
  teacher: string;
  files: File[];
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const t = text.replace(/^\ufeff/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (t[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (c !== "\r") cell += c;
  }
  row.push(cell);
  rows.push(row);
  return rows.filter((r) => r.some(Boolean));
}

type PickedFile = File & { webkitRelativePath: string };

export function groupByStudent(files: PickedFile[], logText: string | null): StudentFolder[] {
  const people = new Map<string, Omit<StudentFolder, "files" | "folder">>();
  if (logText) {
    const [head = [], ...rows] = parseCsv(logText);
    const at = (name: string) => head.findIndex((h) => h.trim().toLowerCase() === name);
    const [last, first, grade, teacher, sorted] = ["last name", "first name", "grade", "teacher", "sorted file"].map(at);
    for (const r of rows) {
      const dir = (r[sorted] ?? "").split("/").slice(0, -1).join("/");
      const student = [r[first], r[last]].filter(Boolean).join(" ").trim();
      if (dir && student) people.set(dir, { student, grade: r[grade] ?? "", teacher: r[teacher] ?? "" });
    }
  }
  const out = new Map<string, StudentFolder>();
  for (const f of files) {
    if (!/\.jpe?g$/i.test(f.name) || f.name.startsWith(".")) continue;
    // Drop the picked folder's own name; a photo must sit in a child's folder.
    const parts = f.webkitRelativePath.split("/").slice(1, -1);
    if (!parts.length) continue;
    const folder = parts.join("/");
    let entry = out.get(folder);
    if (!entry) {
      const [last = "", first = ""] = parts[parts.length - 1].split("_");
      const fallback = `${first} ${last}`.replace(/-/g, " ").trim();
      entry = { folder, files: [], ...(people.get(folder) ?? { student: fallback, grade: "", teacher: "" }) };
      out.set(folder, entry);
    }
    entry.files.push(f);
  }
  return [...out.values()].sort((a, b) => a.folder.localeCompare(b.folder, undefined, { numeric: true }));
}
