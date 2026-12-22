"""Digital twin simulation engine — estimates performance metrics."""

from models.schemas import ChipSpec, SimulationMetrics
from engines.physics import _estimate_die_area_mm2, _get_process_data, _estimate_heat_c


def simulate(spec: ChipSpec) -> SimulationMetrics:
    proc = _get_process_data(spec.process_nm)
    area = _estimate_die_area_mm2(spec)
    heat = _estimate_heat_c(spec)

    # Clock frequency (limited by process and thermal)
    clock = min(proc["max_freq_ghz"], 3.0 - (heat - 25) * 0.01)

    # Latency estimate (inverse of clock, plus memory latency)
    mem_latency = {"HBM4": 80, "HBM3E": 90, "HBM3": 100, "LPDDR5X": 120, "LPDDR5": 140}.get(
        spec.memory, 150
    )
    latency = (1000 / (clock * 1000)) + mem_latency

    # Bandwidth estimate
    mem_bw = {
        "HBM4": 2000, "HBM3E": 1200, "HBM3": 800,
        "LPDDR5X": 100, "LPDDR5": 70, "DDR5": 50,
    }.get(spec.memory, 50)

    # Yield
    yield_base = {3: 0.65, 5: 0.75, 7: 0.85, 10: 0.90, 14: 0.93}.get(
        spec.process_nm, 0.95
    )
    area_penalty = max(0, (area - 100) * 0.001)
    yield_pct = max(30, (yield_base - area_penalty) * 100)

    # Cost estimate (wafer cost approximation)
    cost_per_mm2 = {3: 0.20, 5: 0.12, 7: 0.08, 10: 0.05, 14: 0.03}.get(spec.process_nm, 0.02)
    cost = area * cost_per_mm2 * 1000  # per 1000 units

    return SimulationMetrics(
        heat_c=round(heat, 1),
        latency_ns=round(latency, 1),
        clock_ghz=round(clock, 2),
        bandwidth_gbps=round(mem_bw, 1),
        yield_percent=round(yield_pct, 1),
        cost_usd=round(cost, 2),
    )
