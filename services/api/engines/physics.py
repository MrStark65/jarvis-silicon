"""Rule-based physics engine — no AI, only science."""

from models.schemas import ChipSpec, FeasibilityCheck, FeasibilityReport, FeasibilityStatus

# Process node characteristics (approximate industry data)
PROCESS_DATA = {
    3: {"max_freq_ghz": 3.5, "density_million_per_mm2": 250, "voltage_v": 0.75, "leakage_factor": 1.8},
    5: {"max_freq_ghz": 3.2, "density_million_per_mm2": 180, "voltage_v": 0.8, "leakage_factor": 1.4},
    7: {"max_freq_ghz": 3.0, "density_million_per_mm2": 120, "voltage_v": 0.85, "leakage_factor": 1.0},
    10: {"max_freq_ghz": 2.8, "density_million_per_mm2": 80, "voltage_v": 0.9, "leakage_factor": 0.7},
    14: {"max_freq_ghz": 2.5, "density_million_per_mm2": 50, "voltage_v": 0.95, "leakage_factor": 0.5},
    22: {"max_freq_ghz": 2.2, "density_million_per_mm2": 30, "voltage_v": 1.0, "leakage_factor": 0.35},
    28: {"max_freq_ghz": 2.0, "density_million_per_mm2": 20, "voltage_v": 1.05, "leakage_factor": 0.25},
    40: {"max_freq_ghz": 1.8, "density_million_per_mm2": 12, "voltage_v": 1.1, "leakage_factor": 0.15},
    65: {"max_freq_ghz": 1.5, "density_million_per_mm2": 6, "voltage_v": 1.15, "leakage_factor": 0.1},
    90: {"max_freq_ghz": 1.2, "density_million_per_mm2": 3, "voltage_v": 1.2, "leakage_factor": 0.05},
}


def _get_process_data(process_nm: int) -> dict:
    if process_nm in PROCESS_DATA:
        return PROCESS_DATA[process_nm]
    closest = min(PROCESS_DATA.keys(), key=lambda x: abs(x - process_nm))
    return PROCESS_DATA[closest]


def _estimate_die_area_mm2(spec: ChipSpec) -> float:
    """Estimate die area from TOPS, cores, and process node."""
    proc = _get_process_data(spec.process_nm)
    density = proc["density_million_per_mm2"]

    # Rough: each TOPS needs ~0.5mm² at 7nm, scales with process
    tops_area = (spec.tops / 100) * 0.5 * (7 / spec.process_nm)
    core_area = spec.cores * 0.1 * (7 / spec.process_nm)
    memory_ctrl_area = 2.0 * (7 / spec.process_nm)
    io_area = 1.5

    return tops_area + core_area + memory_ctrl_area + io_area


def _estimate_heat_c(spec: ChipSpec) -> float:
    """Estimate junction temperature from power and assumed cooling."""
    ambient = 25.0
    # Rough thermal resistance: smaller die + higher power = hotter
    area = _estimate_die_area_mm2(spec)
    thermal_resistance = max(0.3, 5.0 / area)
    return ambient + spec.power_w * thermal_resistance


def check_physics(spec: ChipSpec) -> list[FeasibilityCheck]:
    checks: list[FeasibilityCheck] = []
    proc = _get_process_data(spec.process_nm)
    area = _estimate_die_area_mm2(spec)
    heat = _estimate_heat_c(spec)

    # Power density check
    power_density = spec.power_w / area if area > 0 else spec.power_w
    if power_density > 50:
        checks.append(FeasibilityCheck(
            category="Power Density",
            status=FeasibilityStatus.IMPOSSIBLE,
            message=f"Power density {power_density:.1f} W/mm² exceeds safe limits (>50 W/mm²)",
            details="Requires advanced liquid cooling or power reduction",
        ))
    elif power_density > 30:
        checks.append(FeasibilityCheck(
            category="Power Density",
            status=FeasibilityStatus.NEEDS_OPTIMIZATION,
            message=f"Power density {power_density:.1f} W/mm² is high — advanced cooling recommended",
        ))
    else:
        checks.append(FeasibilityCheck(
            category="Power Density",
            status=FeasibilityStatus.POSSIBLE,
            message=f"Power density {power_density:.1f} W/mm² is within acceptable range",
        ))

    # Thermal check
    if heat > 125:
        checks.append(FeasibilityCheck(
            category="Thermal",
            status=FeasibilityStatus.IMPOSSIBLE,
            message=f"Estimated junction temperature {heat:.0f}°C exceeds maximum (125°C)",
            details="Reduce power, improve cooling, or increase die area",
        ))
    elif heat > 95:
        checks.append(FeasibilityCheck(
            category="Thermal",
            status=FeasibilityStatus.NEEDS_OPTIMIZATION,
            message=f"Estimated junction temperature {heat:.0f}°C — thermal management required",
        ))
    else:
        checks.append(FeasibilityCheck(
            category="Thermal",
            status=FeasibilityStatus.POSSIBLE,
            message=f"Estimated junction temperature {heat:.0f}°C is acceptable",
        ))

    # TOPS per watt efficiency
    tops_per_watt = spec.tops / spec.power_w if spec.power_w > 0 else 0
    if tops_per_watt > 20:
        checks.append(FeasibilityCheck(
            category="Efficiency",
            status=FeasibilityStatus.NEEDS_OPTIMIZATION,
            message=f"{tops_per_watt:.1f} TOPS/W is ambitious — may need process optimization",
            details="Current state-of-art AI accelerators achieve 5-15 TOPS/W",
        ))
    else:
        checks.append(FeasibilityCheck(
            category="Efficiency",
            status=FeasibilityStatus.POSSIBLE,
            message=f"{tops_per_watt:.1f} TOPS/W is achievable",
        ))

    # Voltage / frequency at process node
    checks.append(FeasibilityCheck(
        category="Process Node",
        status=FeasibilityStatus.POSSIBLE,
        message=f"{spec.process_nm}nm process supports up to {proc['max_freq_ghz']} GHz",
        details=f"Operating voltage ~{proc['voltage_v']}V, density ~{proc['density_million_per_mm2']}M transistors/mm²",
    ))

    # Die area sanity
    if area > 800:
        checks.append(FeasibilityCheck(
            category="Die Area",
            status=FeasibilityStatus.NEEDS_OPTIMIZATION,
            message=f"Estimated die area {area:.0f} mm² exceeds reticle limit (~800 mm²)",
            details="Consider chiplet/multi-die approach",
        ))
    else:
        checks.append(FeasibilityCheck(
            category="Die Area",
            status=FeasibilityStatus.POSSIBLE,
            message=f"Estimated die area {area:.1f} mm² is within manufacturing limits",
        ))

    return checks


def run_physics_validation(spec: ChipSpec) -> FeasibilityReport:
    checks = check_physics(spec)

    if any(c.status == FeasibilityStatus.IMPOSSIBLE for c in checks):
        overall = FeasibilityStatus.IMPOSSIBLE
    elif any(c.status == FeasibilityStatus.NEEDS_OPTIMIZATION for c in checks):
        overall = FeasibilityStatus.NEEDS_OPTIMIZATION
    else:
        overall = FeasibilityStatus.POSSIBLE

    return FeasibilityReport(overall=overall, checks=checks)
