import { readFile } from "node:fs/promises";

async function main() {
    const buffer = await readFile(
        "public/models/aircraft.glb"
    );

    const magic = buffer.toString("ascii", 0, 4);

    if (magic !== "glTF") {
        throw new Error("Invalid GLB file");
    }

    const version = buffer.readUInt32LE(4);

    const jsonLength = buffer.readUInt32LE(12);

    const jsonType = buffer.readUInt32LE(16);

    if (jsonType !== 0x4e4f534a) {
        throw new Error("Invalid GLB JSON chunk");
    }

    const json = JSON.parse(
        buffer.toString("utf8", 20, 20 + jsonLength)
    );

    console.log("GLB version:", version);
    console.log("File size:", buffer.length, "bytes");

    console.log("Meshes:", json.meshes?.length ?? 0);
    console.log("Materials:", json.materials?.length ?? 0);
    console.log("Textures:", json.textures?.length ?? 0);
    console.log("Nodes:", json.nodes?.length ?? 0);

    console.log("\nMesh details:");

    console.dir(json.meshes, {
        depth: null,
    });

    console.log("\nNode details:");

    console.dir(json.nodes, {
        depth: null,
    });
}

main().catch(console.error);