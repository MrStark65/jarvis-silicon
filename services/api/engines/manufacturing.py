"""Manufacturing feasibility engine — DRC, yield, packaging checks."""

from models.schemas import ChipSpec, FeasibilityCheck, FeasibilityReport, FeasibilityStatus

# Foundry availability by process node
FOUNDRY_NODES = {
    3: {"foundries": ["TSMC", "Samsung"], "yield_base": 0.65, "cost_multiplier": 3.0},
    5: {"foundries": ["TSMC", "Samsung"], "yield_base": 0.75, "cost_multiplier": 2.0},
    7: {"foundries": ["TSMC", "Samsung", "Intel"], "yield_base": 0.85, "cost_multiplier": 1.5},
    10: {"foundries": ["TSMC", "Samsung", "Intel"], "yield_base": 0.90, "cost_multiplier": 1.2},
    14: {"foundries": ["TSMC", "Samsung", "GlobalFoundries"], "yield_base": 0.93, "cost_multiplier": 1.0},
    22: {"foundries": ["TSMC", "GlobalFoundries"], "yield_base": 0.95, "cost_multiplier": 0.7},
    28: {"foundries": ["TSMC", "Samsung", "GlobalFoundries"], "yield_base": 0.96, "cost_multiplier": 0.5},
}


def _estimate_die_area(spec: ChipSpec) -> float:
    tops_area = (spec.tops / 100) * 0.5 * (7 / spec.process_nm)
    core_area = spec.cores * 0.1 * (7 / spec.process_nm)
    return tops_area + core_area + 3.5 * (7 / spec.process_nm)


def _get_foundry_data(process_nm: int) -> dict:
    if process_nm in FOUNDRY_NODES:
        return FOUNDRY_NODES[process_nm]
    closest = min(FOUNDRY_NODES.keys(), key=lambda x: abs(x - process_nm))
    return FOUNDRY_NODES[closest]


def check_manufacturing(spec: ChipSpec) -> list[FeasibilityCheck]:
    checks: list[FeasibilityCheck] = []
    foundry = _get_foundry_data(spec.process_nm)
    area = _estimate_die_area(spec)

    # Foundry availability
    checks.append(FeasibilityCheck(
        category="Foundry",
        status=FeasibilityStatus.POSSIBLE,
        message=f"{spec.process_nm}nm available at: {', '.join(foundry['foundries'])}",
    ))

    # Metal layers (more complex chips need more layers)
    required_layers = 12 if spec.tops > 200 else 10 if spec.tops > 50 else 8
    checks.append(FeasibilityCheck(
        category="Routing",
        status=FeasibilityStatus.POSSIBLE,
        message=f"Estimated {required_layers} metal layers required for routing",
        details="Standard for this complexity class",
    ))

    # DRC — design rule check (rule-based approximation)
    min_feature = spec.process_nm
    if min_feature < 5:
        checks.append(FeasibilityCheck(
            category="DRC",
            status=FeasibilityStatus.NEEDS_OPTIMIZATION,
            message=f"Sub-5nm DRC rules are extremely strict — expect long design cycles",
        ))
    else:
        checks.append(FeasibilityCheck(
            category="DRC",
            status=FeasibilityStatus.POSSIBLE,
            message=f"DRC rules for {spec.process_nm}nm are well-established",
        ))

    # Yield estimation
    yield_base = foundry["yield_base"]
    area_penalty = max(0, (area - 100) * 0.001)
    estimated_yield = max(0.3, yield_base - area_penalty)

    if estimated_yield < 0.5:
        checks.append(FeasibilityCheck(
            category="Yield",
            status=FeasibilityStatus.NEEDS_OPTIMIZATION,
            message=f"Estimated yield {estimated_yield*100:.0f}% is low due to die size",
            details="Consider die shrinking or redundancy",
        ))
    else:
        checks.append(FeasibilityCheck(
            category="Yield",
            status=FeasibilityStatus.POSSIBLE,
            message=f"Estimated yield {estimated_yield*100:.0f}%",
        ))

    # Package check
    if area > 400:
        checks.append(FeasibilityCheck(
            category="Package",
            status=FeasibilityStatus.NEEDS_OPTIMIZATION,
            message="Large die requires advanced packaging (2.5D/3D)",
            details="Consider CoWoS or similar interposer technology",
        ))
    elif spec.power_w > 100:
        checks.append(FeasibilityCheck(
            category="Package",
            status=FeasibilityStatus.NEEDS_OPTIMIZATION,
            message=f"{spec.power_w}W requires high-TDP package with enhanced cooling interface",
        ))
    else:
        checks.append(FeasibilityCheck(
            category="Package",
            status=FeasibilityStatus.POSSIBLE,
            message="Standard BGA/FCBGA packaging suitable",
        ))

    # Memory interface check
    high_bw_memories = {"HBM3", "HBM3E", "HBM4", "LPDDR5X"}
    if spec.memory in high_bw_memories:
        checks.append(FeasibilityCheck(
            category="Memory Interface",
            status=FeasibilityStatus.POSSIBLE,
            message=f"{spec.memory} interface is supported at {spec.process_nm}nm",
        ))
    else:
        checks.append(FeasibilityCheck(
            category="Memory Interface",
            status=FeasibilityStatus.POSSIBLE,
            message=f"{spec.memory} interface is standard and well-supported",
        ))

    return checks


def run_manufacturing_validation(spec: ChipSpec) -> FeasibilityReport:
    checks = check_manufacturing(spec)

    if any(c.status == FeasibilityStatus.IMPOSSIBLE for c in checks):
        overall = FeasibilityStatus.IMPOSSIBLE
    elif any(c.status == FeasibilityStatus.NEEDS_OPTIMIZATION for c in checks):
        overall = FeasibilityStatus.NEEDS_OPTIMIZATION
    else:
        overall = FeasibilityStatus.POSSIBLE

    return FeasibilityReport(overall=overall, checks=checks)
