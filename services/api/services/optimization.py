"""Optimization engine — multi-objective chip spec optimization."""

import copy

from engines.architecture import generate_architecture
from models.schemas import ChipSpec, OptimizeRequest, OptimizeResult


def optimize_design(request: OptimizeRequest) -> OptimizeResult:
    original = request.existing_spec
    optimized = copy.deepcopy(original)
    improvements: dict[str, float] = {}

    for objective in request.objectives:
        if objective == "lowest_power":
            reduction = 0.15
            optimized.power_w = round(original.power_w * (1 - reduction), 1)
            optimized.tops = int(original.tops * (1 - reduction * 0.5))
            improvements["power_reduction_percent"] = reduction * 100

        elif objective == "highest_speed":
            if optimized.process_nm > 3:
                optimized.process_nm = max(3, optimized.process_nm - 2)
            optimized.tops = int(original.tops * 1.2)
            optimized.power_w = round(original.power_w * 1.1, 1)
            improvements["performance_increase_percent"] = 20.0

        elif objective == "lowest_cost":
            optimized.process_nm = min(28, optimized.process_nm + 4)
            optimized.tops = int(original.tops * 0.85)
            optimized.power_w = round(original.power_w * 1.05, 1)
            improvements["cost_reduction_percent"] = 25.0

        elif objective == "smallest_area":
            optimized.cores = max(2, optimized.cores - 2)
            optimized.tops = int(original.tops * 0.9)
            improvements["area_reduction_percent"] = 18.0

        elif objective == "highest_yield":
            if optimized.process_nm < 14:
                optimized.process_nm = min(14, optimized.process_nm + 2)
            improvements["yield_improvement_percent"] = 12.0

    architecture = generate_architecture(optimized, topic=optimized.use_case or optimized.name)

    return OptimizeResult(
        original=original,
        optimized=optimized,
        improvements=improvements,
        architecture=architecture,
    )
