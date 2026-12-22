"""Architecture generator — creates varied chip block diagrams from specs and use-case."""

import hashlib
import uuid

from models.schemas import (
    ArchitectureBlock,
    ArchitectureConnection,
    BlockType,
    ChipArchitecture,
    ChipSpec,
)


def _block(
    block_type: BlockType,
    label: str,
    x: float,
    y: float,
    w: float,
    h: float,
    power_mw: float,
    area_mm2: float,
) -> ArchitectureBlock:
    return ArchitectureBlock(
        id=str(uuid.uuid4())[:8],
        type=block_type,
        label=label,
        x=x,
        y=y,
        width=w,
        height=h,
        power_mw=power_mw,
        area_mm2=area_mm2,
    )


def _connect(source: str, target: str, bandwidth: float) -> ArchitectureConnection:
    return ArchitectureConnection(
        id=str(uuid.uuid4())[:8],
        source=source,
        target=target,
        bandwidth_gbps=bandwidth,
    )


def infer_layout_profile(spec: ChipSpec, topic: str | None = None) -> str:
    """Pick a floorplan style from use-case keywords and spec ratios."""
    text = f"{topic or ''} {spec.use_case or ''} {spec.name}".lower()

    if any(k in text for k in ("mobile", "phone", "fps", "handheld", "wearable", "battery")):
        return "mobile_soc"
    if any(k in text for k in ("neuromorphic", "spiking", "event-driven", "brain")):
        return "neuromorphic"
    if any(k in text for k in ("memory", "pim", "in-memory", "dram", "hbm stack")):
        return "pim_compute"
    if any(k in text for k in ("datacenter", "server", "cloud", "training", "hyperscale")):
        return "datacenter"
    if any(k in text for k in ("automotive", "adas", "vehicle", "robot", "drone")):
        return "automotive"
    if any(k in text for k in ("optical", "photonic", "silicon photonic")):
        return "photonic"
    if spec.tops > 400 and spec.power_w > 80:
        return "datacenter"
    if spec.tops > 150 and spec.power_w < 30:
        return "edge_ai"
    if spec.power_w < 8 or spec.cores <= 4:
        return "mobile_soc"
    if "hbm" in spec.memory.lower():
        return "ai_accelerator"
    return "edge_ai"


def _variant_offset(variant: int) -> tuple[float, float]:
    """Slight position jitter so research ideas don't overlap visually."""
    h = int(hashlib.md5(str(variant).encode()).hexdigest()[:4], 16)
    return ((h % 40) - 20, ((h >> 4) % 40) - 20)


def _build_mobile_soc(spec: ChipSpec, scale: float, ox: float, oy: float) -> tuple[list, list]:
    blocks = []
    noc = _block(BlockType.NOC, "NoC Mesh", 280 + ox, 220 + oy, 180, 100, 400, 0.8 * scale)
    blocks.append(noc)
    cpu = _block(
        BlockType.CPU, f"CPU x{spec.cores}", 60 + ox, 100 + oy, 150, 90,
        spec.cores * 180 * scale, spec.cores * 0.06 * scale,
    )
    blocks.append(cpu)
    if spec.needs_ai is not False:
        npu = _block(
            BlockType.NPU, f"NPU {spec.tops}T", 60 + ox, 280 + oy, 160, 100,
            spec.power_w * 600, (spec.tops / 80) * 0.35 * scale,
        )
        blocks.append(npu)
    isp = _block(BlockType.ISP, "ISP / Display", 280 + ox, 60 + oy, 130, 70, 350, 0.6 * scale)
    blocks.append(isp)
    mem = _block(BlockType.MEMORY_CONTROLLER, spec.memory, 480 + ox, 100 + oy, 120, 80, 500, 1.0 * scale)
    blocks.append(mem)
    cache = _block(BlockType.CACHE, "SLC Cache", 480 + ox, 220 + oy, 120, 70, 400, 0.9 * scale)
    blocks.append(cache)
    usb = _block(BlockType.USB, "USB-C", 640 + ox, 280 + oy, 90, 50, 120, 0.2 * scale)
    blocks.append(usb)
    sec = _block(BlockType.SECURITY, "Secure Enclave", 640 + ox, 100 + oy, 90, 60, 200, 0.3 * scale)
    blocks.append(sec)
    return blocks, [noc]


def _build_ai_accelerator(spec: ChipSpec, scale: float, ox: float, oy: float) -> tuple[list, list]:
    blocks = []
    noc = _block(BlockType.NOC, "Crossbar NoC", 320 + ox, 260 + oy, 220, 140, 800, 1.5 * scale)
    blocks.append(noc)
    tc_count = max(2, spec.tops // 40)
    tc = _block(
        BlockType.TENSOR_CORE, f"Systolic Array x{tc_count}", 80 + ox, 80 + oy, 220, 160,
        spec.power_w * 700, (spec.tops / 50) * 0.5 * scale,
    )
    blocks.append(tc)
    npu = _block(
        BlockType.NPU, f"Matrix Engine {spec.tops}T", 80 + ox, 300 + oy, 220, 140,
        spec.power_w * 500, (spec.tops / 60) * 0.45 * scale,
    )
    blocks.append(npu)
    cpu = _block(BlockType.CPU, f"Mgmt CPU x{min(spec.cores, 4)}", 560 + ox, 80 + oy, 100, 70, 300, 0.4 * scale)
    blocks.append(cpu)
    mem0 = _block(BlockType.MEMORY_CONTROLLER, f"{spec.memory} Ch0", 560 + ox, 200 + oy, 130, 90, 900, 1.8 * scale)
    mem1 = _block(BlockType.MEMORY_CONTROLLER, f"{spec.memory} Ch1", 560 + ox, 340 + oy, 130, 90, 900, 1.8 * scale)
    blocks.extend([mem0, mem1])
    pcie = _block(BlockType.PCIE, spec.pcie or "PCIe Gen5", 720 + ox, 140 + oy, 110, 60, 350, 0.5 * scale)
    blocks.append(pcie)
    return blocks, [noc]


def _build_datacenter(spec: ChipSpec, scale: float, ox: float, oy: float) -> tuple[list, list]:
    blocks = []
    noc = _block(BlockType.NOC, "Tile NoC Fabric", 300 + ox, 300 + oy, 280, 180, 1200, 2.5 * scale)
    blocks.append(noc)
    for i, (x, y) in enumerate([(80, 80), (80, 280), (80, 480), (720, 80), (720, 280)]):
        if i >= max(2, spec.cores // 4):
            break
        blocks.append(_block(
            BlockType.CPU, f"CPU Tile {i+1}", x + ox, y + oy, 140, 120,
            400 * scale, 0.5 * scale,
        ))
    npu = _block(
        BlockType.NPU, f"AI Core {spec.tops}T", 280 + ox, 80 + oy, 200, 140,
        spec.power_w * 800, (spec.tops / 40) * 0.6 * scale,
    )
    blocks.append(npu)
    for i, y in enumerate([80, 220, 360, 500]):
        blocks.append(_block(
            BlockType.MEMORY_CONTROLLER, f"HBM Stack {i+1}", 520 + ox, y + oy, 110, 90,
            700, 1.6 * scale,
        ))
    pcie = _block(BlockType.PCIE, "PCIe Gen5 x16", 680 + ox, 480 + oy, 120, 70, 400, 0.6 * scale)
    eth = _block(BlockType.ETHERNET, "400G Ethernet", 680 + ox, 80 + oy, 120, 60, 350, 0.5 * scale)
    blocks.extend([pcie, eth])
    return blocks, [noc]


def _build_neuromorphic(spec: ChipSpec, scale: float, ox: float, oy: float) -> tuple[list, list]:
    blocks = []
    noc = _block(BlockType.NOC, "Ring NoC", 350 + ox, 250 + oy, 120, 120, 300, 0.5 * scale)
    blocks.append(noc)
    for i in range(min(8, spec.cores)):
        angle_x = 120 + (i % 4) * 160
        angle_y = 80 + (i // 4) * 320
        blocks.append(_block(
            BlockType.NPU, f"SNN Core {i+1}", angle_x + ox, angle_y + oy, 90, 70,
            spec.power_w * 80, 0.25 * scale,
        ))
    mem = _block(BlockType.MEMORY_CONTROLLER, "Synaptic SRAM", 520 + ox, 250 + oy, 140, 100, 200, 0.8 * scale)
    blocks.append(mem)
    return blocks, [noc]


def _build_pim(spec: ChipSpec, scale: float, ox: float, oy: float) -> tuple[list, list]:
    blocks = []
    mem = _block(BlockType.MEMORY_CONTROLLER, f"PIM Array ({spec.memory})", 260 + ox, 200 + oy, 280, 200, 1500, 4.0 * scale)
    blocks.append(mem)
    noc = _block(BlockType.NOC, "Bank Interconnect", 300 + ox, 420 + oy, 200, 60, 400, 0.6 * scale)
    blocks.append(noc)
    for i, (x, y) in enumerate([(80, 120), (580, 120), (80, 380), (580, 380)]):
        blocks.append(_block(
            BlockType.TENSOR_CORE, f"MAC Bank {i+1}", x + ox, y + oy, 120, 90,
            spec.power_w * 150, 0.7 * scale,
        ))
    cpu = _block(BlockType.CPU, "Control CPU", 340 + ox, 80 + oy, 100, 60, 250, 0.3 * scale)
    blocks.append(cpu)
    return blocks, [noc, mem]


def _build_automotive(spec: ChipSpec, scale: float, ox: float, oy: float) -> tuple[list, list]:
    blocks = []
    noc = _block(BlockType.NOC, "Safety NoC", 300 + ox, 240 + oy, 200, 120, 600, 1.2 * scale)
    blocks.append(noc)
    cpu = _block(BlockType.CPU, f"Lockstep CPU x{spec.cores}", 80 + ox, 120 + oy, 170, 100, spec.cores * 250 * scale, spec.cores * 0.1 * scale)
    blocks.append(cpu)
    npu = _block(BlockType.NPU, f"Perception {spec.tops}T", 80 + ox, 320 + oy, 170, 120, spec.power_w * 500, (spec.tops / 70) * 0.4 * scale)
    blocks.append(npu)
    isp = _block(BlockType.ISP, "Multi-Cam ISP", 520 + ox, 80 + oy, 150, 90, 600, 1.0 * scale)
    blocks.append(isp)
    sec = _block(BlockType.SECURITY, "HSM / ASIL-D", 520 + ox, 220 + oy, 130, 80, 300, 0.5 * scale)
    blocks.append(sec)
    eth = _block(BlockType.ETHERNET, "Automotive Ethernet", 520 + ox, 360 + oy, 130, 60, 250, 0.4 * scale)
    blocks.append(eth)
    cache = _block(BlockType.CACHE, "Deterministic Cache", 680 + ox, 160 + oy, 100, 120, 450, 1.1 * scale)
    blocks.append(cache)
    return blocks, [noc]


def _build_photonic(spec: ChipSpec, scale: float, ox: float, oy: float) -> tuple[list, list]:
    blocks = []
    noc = _block(BlockType.NOC, "Electronic NoC", 320 + ox, 280 + oy, 180, 100, 500, 1.0 * scale)
    blocks.append(noc)
    photonic = _block(BlockType.NPU, "Photonic MAC Array", 100 + ox, 120 + oy, 240, 140, spec.power_w * 400, 2.0 * scale)
    blocks.append(photonic)
    laser = _block(BlockType.ISP, "Laser Modulators", 100 + ox, 320 + oy, 160, 80, 800, 1.5 * scale)
    blocks.append(laser)
    npu = _block(BlockType.TENSOR_CORE, f"Electronic Fallback {spec.tops}T", 400 + ox, 120 + oy, 160, 100, spec.power_w * 300, 0.8 * scale)
    blocks.append(npu)
    mem = _block(BlockType.MEMORY_CONTROLLER, spec.memory, 400 + ox, 320 + oy, 140, 90, 700, 1.2 * scale)
    blocks.append(mem)
    return blocks, [noc]


def _build_edge_ai(spec: ChipSpec, scale: float, ox: float, oy: float) -> tuple[list, list]:
    blocks = []
    noc = _block(BlockType.NOC, "AXI NoC", 260 + ox, 200 + oy, 160, 100, 350, 0.7 * scale)
    blocks.append(noc)
    npu = _block(BlockType.NPU, f"Edge NPU {spec.tops}T", 80 + ox, 180 + oy, 140, 120, spec.power_w * 550, (spec.tops / 90) * 0.38 * scale)
    blocks.append(npu)
    cpu = _block(BlockType.CPU, f"CPU x{spec.cores}", 80 + ox, 60 + oy, 140, 80, spec.cores * 150 * scale, spec.cores * 0.05 * scale)
    blocks.append(cpu)
    tc = _block(BlockType.TENSOR_CORE, "INT8 Engine", 80 + ox, 340 + oy, 140, 70, spec.power_w * 200, 0.4 * scale)
    blocks.append(tc)
    mem = _block(BlockType.MEMORY_CONTROLLER, spec.memory, 460 + ox, 120 + oy, 120, 80, 450, 0.9 * scale)
    blocks.append(mem)
    cache = _block(BlockType.CACHE, "L2 Shared", 460 + ox, 240 + oy, 120, 70, 350, 0.7 * scale)
    blocks.append(cache)
    usb = _block(BlockType.USB, "USB 3.2", 460 + ox, 350 + oy, 100, 50, 130, 0.2 * scale)
    blocks.append(usb)
    return blocks, [noc]


BUILDERS = {
    "mobile_soc": _build_mobile_soc,
    "ai_accelerator": _build_ai_accelerator,
    "datacenter": _build_datacenter,
    "neuromorphic": _build_neuromorphic,
    "pim_compute": _build_pim,
    "automotive": _build_automotive,
    "photonic": _build_photonic,
    "edge_ai": _build_edge_ai,
}


def generate_architecture(
    spec: ChipSpec,
    topic: str | None = None,
    profile: str | None = None,
    variant: int = 0,
) -> ChipArchitecture:
    scale = max(0.5, 7 / spec.process_nm)
    layout = profile or infer_layout_profile(spec, topic)
    builder = BUILDERS.get(layout, _build_edge_ai)
    ox, oy = _variant_offset(variant)

    blocks, hubs = builder(spec, scale, ox, oy)

    connections: list[ArchitectureConnection] = []
    hub_ids = {h.id for h in hubs}
    for block in blocks:
        if block.id in hub_ids:
            continue
        hub = hubs[0]
        bw = 128.0 if block.type in (BlockType.NPU, BlockType.TENSOR_CORE, BlockType.MEMORY_CONTROLLER) else 32.0
        connections.append(_connect(block.id, hub.id, bw))
        connections.append(_connect(hub.id, block.id, bw))

    # Direct high-bandwidth links for some profiles
    if layout == "ai_accelerator" and len(blocks) >= 3:
        connections.append(_connect(blocks[1].id, blocks[2].id, 256.0))
    if layout == "pim_compute" and len(blocks) >= 2:
        for b in blocks[2:6]:
            connections.append(_connect(b.id, blocks[0].id, 512.0))

    total_power = sum(b.power_mw or 0 for b in blocks) / 1000
    total_area = sum(b.area_mm2 or 0 for b in blocks)

    return ChipArchitecture(
        blocks=blocks,
        connections=connections,
        total_area_mm2=round(total_area, 2),
        total_power_w=round(total_power, 2),
        layout_profile=layout,
    )
