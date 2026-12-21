"""Runs one program that an assistant wrote.

Talks to VERA in JSON lines. The first line in is the program. Each line out is
a tool call, answered with one line in, or the end of the program.
"""

import datetime
import decimal
import io
import json
import linecache
import os
import re
import sys
import traceback

import numpy as np
import pandas as pd

FILE_NAME = "program.py"
# A leading zero means a code, such as a postal code, and stays text.
NUMBER = re.compile(r"-?(0|[1-9]\d*)(\.\d+)?")

# The program prints to a buffer, so only this file writes to VERA.
to_vera = os.fdopen(os.dup(1), "w", encoding="utf-8")
from_vera = os.fdopen(os.dup(0), "r", encoding="utf-8")


class ToolError(Exception):
    """What a tool answered instead of a result."""


def send(message):
    to_vera.write(json.dumps(message) + "\n")
    to_vera.flush()


def with_numbers(values):
    """Databases may send numbers as text; a column of them becomes numbers."""
    known = [value for value in values if value is not None]
    if not known or not all(isinstance(value, str) and NUMBER.fullmatch(value) for value in known):
        return values
    to_number = float if any("." in value for value in known) else int
    return [None if value is None else to_number(value) for value in values]


def read_result(text):
    """A table as a DataFrame, other JSON as Python values, and anything else as text."""
    try:
        data = json.loads(text)
    except ValueError:
        return text
    if not (isinstance(data, dict) and isinstance(data.get("columns"), list) and isinstance(data.get("rows"), list)):
        return data
    if data.get("truncated"):
        total = f" of {data['rowCount']}" if "rowCount" in data else ""
        raise ToolError(
            f"The tool returned only the first {len(data['rows'])}{total} rows. "
            "Total the data in the query, or fetch it in parts that each fit."
        )
    return pd.DataFrame({column: with_numbers([row[column] for row in data["rows"]]) for column in data["columns"]})


def tool_function(name):
    def call(*positional, **arguments):
        if positional:
            raise TypeError(f"{name}() takes its arguments by name")
        send({"call": name, "arguments": arguments})
        answer = json.loads(from_vera.readline())
        if "error" in answer:
            raise ToolError(answer["error"])
        return read_result(answer["result"])

    call.__name__ = name
    return call


def to_json(value):
    if isinstance(value, np.generic):
        return plain(value.item())
    if isinstance(value, decimal.Decimal):
        return float(value)
    if isinstance(value, (datetime.date, datetime.datetime)):
        return value.isoformat()
    if isinstance(value, np.ndarray):
        return plain(value.tolist())
    if isinstance(value, (set, frozenset)):
        return plain(list(value))
    if isinstance(value, (pd.DataFrame, pd.Series)):
        return table(value)
    return str(value)


def plain(value):
    """The value with its blanks as null, which JSON has no other way to write."""
    if isinstance(value, dict):
        return {str(key): plain(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [plain(item) for item in value]
    if value is pd.NaT or value is pd.NA:
        return None
    if isinstance(value, (float, np.floating)) and not np.isfinite(value):
        return None
    return value


def table(data):
    frame = data.to_frame() if isinstance(data, pd.Series) else data
    has_labels = any(name is not None for name in frame.index.names) or not pd.api.types.is_integer_dtype(frame.index.dtype)
    frame = frame.reset_index() if has_labels else frame
    columns = ["_".join(str(part) for part in name if part != "") if isinstance(name, tuple) else str(name) for name in frame.columns]
    if len(set(columns)) < len(columns):
        raise ValueError(f"The table in result has repeated column names: {', '.join(columns)}")
    rows = [dict(zip(columns, row)) for row in frame.itertuples(index=False, name=None)]
    return {"columns": columns, "rows": plain(rows)}


def as_table(result):
    """The result as a DataFrame when the program wrote its table another way, such as a list of rows."""
    if isinstance(result, dict) and set(result) == {"columns", "rows"}:
        return pd.DataFrame(result["rows"], columns=result["columns"])
    if isinstance(result, list) and result and all(isinstance(row, dict) for row in result):
        return pd.DataFrame(result)
    return result


def failure_of(error, code):
    """The error with the lines of the program that led to it."""
    if isinstance(error, SyntaxError):
        return "".join(traceback.format_exception_only(error)).strip()
    linecache.cache[FILE_NAME] = (len(code), None, code.splitlines(keepends=True), FILE_NAME)
    frames = [frame for frame in traceback.extract_tb(error.__traceback__) if frame.filename == FILE_NAME]
    return "".join(traceback.format_list(frames) + traceback.format_exception_only(error)).strip()


def run(code, functions):
    printed = sys.stdout = sys.stderr = io.StringIO()
    sys.stdin = io.StringIO()
    pd.set_option("display.max_rows", None, "display.max_columns", None, "display.width", None)
    names = {"__name__": "__main__", "pd": pd, "np": np, "ToolError": ToolError}
    names.update({name: tool_function(name) for name in functions})
    try:
        exec(compile(code, FILE_NAME, "exec"), names)
        result = as_table(names.get("result"))
        value = table(result) if isinstance(result, (pd.DataFrame, pd.Series)) else plain(result)
        ending = {"result": None if value is None else json.dumps(value, default=to_json, ensure_ascii=False)}
    except (Exception, SystemExit) as error:
        ending = {"error": failure_of(error, code)}
    return {**ending, "printed": printed.getvalue()}


program = json.loads(from_vera.readline())
send({"end": run(program["code"], program["functions"])})
