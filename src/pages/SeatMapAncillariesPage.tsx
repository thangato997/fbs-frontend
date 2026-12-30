// Nhóm ghế theo hàng (đọc từ seatMapQuery.data.rows theo schema OpenAPI)
  const seatsByRow = React.useMemo(() => {
    type FlatSeat = {
      seatNumber: string;
      seatType: string;
      status: string;
      extraFee: number;
    };

    const rawRows = (seatMapQuery.data?.rows ?? []) as Array<{
      rowNumber?: number;
      seats?: FlatSeat[];
    }>;

    return rawRows
      .map((row, idx) => {
        const rowNum = row.rowNumber ?? idx + 1;
        return [rowNum, row.seats ?? []] as [number, FlatSeat[]];
      })
      .sort((a, b) => a[0] - b[0]);
  }, [seatMapQuery.data]);
