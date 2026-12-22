"""Design report generator."""

import uuid
from datetime import datetime, timezone

from models.schemas import (
    ChipArchitecture,
    ChipSpec,
    DesignReport,
    FeasibilityReport,
    SimulationMetrics,
)


def generate_report(
    spec: ChipSpec,
    architecture: ChipArchitecture,
    physics: FeasibilityReport,
    manufacturing: FeasibilityReport,
    simulation: SimulationMetrics,
) -> DesignReport:
    all_checks = physics.checks + manufacturing.checks
    impossible = [c for c in all_checks if c.status.value == "impossible"]
    needs_opt = [c for c in all_checks if c.status.value == "needs_optimization"]

    if impossible:
        overall = "impossible"
        summary = (
            f"The proposed {spec.name} design has critical feasibility issues that must be "
            f"resolved before proceeding. {len(impossible)} check(s) failed."
        )
    elif needs_opt:
        overall = "needs_optimization"
        summary = (
            f"The {spec.name} design is feasible with optimizations. "
            f"{spec.tops} TOPS at {spec.power_w}W on {spec.process_nm}nm process. "
            f"{len(needs_opt)} area(s) need attention."
        )
    else:
        overall = "possible"
        summary = (
            f"The {spec.name} design passes all feasibility checks. "
            f"{spec.tops} TOPS at {spec.power_w}W on {spec.process_nm}nm process, "
            f"estimated die area {architecture.total_area_mm2} mm²."
        )

    recommendations: list[str] = []

    if simulation.heat_c > 85:
        recommendations.append(
            f"Thermal: Junction temp {simulation.heat_c}°C — add heat spreader or reduce power budget"
        )
    if simulation.yield_percent < 70:
        recommendations.append(
            f"Yield: {simulation.yield_percent}% estimated — consider die size reduction"
        )
    tops_per_w = spec.tops / spec.power_w if spec.power_w > 0 else 0
    if tops_per_w < 3:
        recommendations.append("Efficiency: Low TOPS/W — consider more efficient NPU architecture")
    if architecture.total_area_mm2 > 400:
        recommendations.append("Area: Large die — evaluate chiplet/multi-die approach")
    if not recommendations:
        recommendations.append("Design looks good — proceed to detailed RTL design phase")

    combined_feasibility = FeasibilityReport(
        overall=physics.overall if overall != "possible" else manufacturing.overall,
        checks=all_checks,
    )
    if overall == "impossible":
        combined_feasibility.overall = physics.overall
    elif overall == "needs_optimization":
        from models.schemas import FeasibilityStatus
        combined_feasibility.overall = FeasibilityStatus.NEEDS_OPTIMIZATION

    return DesignReport(
        id=str(uuid.uuid4()),
        created_at=datetime.now(timezone.utc).isoformat(),
        spec=spec,
        architecture=architecture,
        feasibility=combined_feasibility,
        simulation=simulation,
        summary=summary,
        recommendations=recommendations,
    )
