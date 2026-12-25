p = "src/studio/Finale.tsx"
s = open(p).read()
start = s.index("const DOCK:")
end = s.index("export const ProofScene")
removed = s[start:end]
assert "export const BridgeScene" in removed, "BridgeScene not in removed block"
assert "export const BridgeSettingsScene" in removed, "BridgeSettingsScene not in removed block"
s = s[:start] + s[end:]
open(p, "w").write(s)
print("removed old bridge block chars:", len(removed))
